import { useEffect, useId, useRef, useState } from 'react'
import { StopCircleIcon } from '@phosphor-icons/react'
import { stopTitle } from '../../lib/agentViews'
import { watchDismiss } from '../../lib/dismiss'
import { iconBtn } from '../../lib/iconButton'
import Tooltip from '../Tooltip'

type Props = {
  /** Requests being worked on: all that stopping would bring back. */
  working: number
  /** Where the confirmation opens from the icon. */
  opens: 'up' | 'down'
  onStop: () => Promise<void>
}

const answer =
  'h-[34px] rounded-md px-3.5 text-13 font-semibold focus-visible:outline-2 focus-visible:outline-focus'

/** The icon that stops every agent, asking first in a small box next to it. */
export default function StopAllButton(props: Props): React.JSX.Element | null {
  // Unmounting with nothing left to stop also closes the confirmation
  return props.working > 0 ? <StopControl {...props} /> : null
}

function StopControl({ working, opens, onStop }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const stopping = useRef(false)
  const titleId = useId()
  const detailId = useId()

  const toggle = (): void => {
    setFailed(false)
    setOpen(!open)
  }

  const dismiss = (): void => {
    triggerRef.current?.focus()
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    keepRef.current?.focus()
    return watchDismiss(document, {
      contains: (target) => rootRef.current?.contains(target as Node) ?? false,
      onEscape: () => {
        triggerRef.current?.focus()
        setOpen(false)
      },
      onOutside: () => setOpen(false)
    })
  }, [open])

  const stop = async (): Promise<void> => {
    if (stopping.current) return
    stopping.current = true
    setFailed(false)
    try {
      await onStop()
      setOpen(false)
    } catch {
      setFailed(true)
    } finally {
      stopping.current = false
    }
  }

  const cycleFocus = (e: React.KeyboardEvent): void => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const next = document.activeElement === keepRef.current ? stopRef : keepRef
    next.current?.focus()
  }

  return (
    <div ref={rootRef} className="relative flex shrink-0">
      <Tooltip
        label="Detener todo"
        align="end"
        side={opens === 'up' ? 'top' : 'bottom'}
        hidden={open}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-label="Detener todo"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggle}
          className={`${iconBtn} aria-expanded:bg-row-hover aria-expanded:text-fg`}
        >
          <StopCircleIcon size={20} />
        </button>
      </Tooltip>
      {open && (
        <div
          role="dialog"
          aria-labelledby={titleId}
          aria-describedby={detailId}
          tabIndex={-1}
          onKeyDown={cycleFocus}
          className={`no-drag absolute right-0 z-30 w-[300px] rounded-2xl border border-btn-outline
            bg-surface p-4 text-left shadow-lg outline-none ${
              // The bar it opens up from can be narrower than the box
              opens === 'up' ? 'bottom-full mb-2 max-w-[100cqw]' : 'top-full mt-2'
            }`}
        >
          <p id={titleId} className="text-[15px] font-semibold text-strong">
            {stopTitle(working)}
          </p>
          <p id={detailId} className="mt-1 text-13 text-muted">
            Vuelven a Borradores. Lo que ya terminó queda para revisar.
          </p>
          {failed && (
            <p role="alert" className="mt-2 text-13 text-danger-fg">
              No se pudieron detener. Probá de nuevo.
            </p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button
              ref={keepRef}
              type="button"
              onClick={dismiss}
              className={`${answer} text-strong hover:bg-row-hover`}
            >
              Seguir
            </button>
            <button
              ref={stopRef}
              type="button"
              onClick={stop}
              className={`${answer} bg-danger-bg text-danger-fg hover:brightness-110`}
            >
              Detener
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
