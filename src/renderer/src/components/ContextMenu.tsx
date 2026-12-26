import { useEffect, useLayoutEffect, useRef } from 'react'
import { formatShortcut } from '../lib/shortcut'

export type MenuEntry =
  { label: string; shortcut?: string; disabled?: boolean; onSelect: () => void } | 'separator'

type Props = {
  label: string
  entries: MenuEntry[]
  /** Opens at this point of the window (right click) instead of under its trigger. */
  position?: { x: number; y: number }
  onClose: () => void
}

/** Dropdown menu under its trigger, right aligned: groups split by separators, shortcuts on the right. */
export default function ContextMenu({
  label,
  entries,
  position,
  onClose
}: Props): React.JSX.Element {
  const ref = useRef<HTMLUListElement>(null)
  const close = useRef(onClose)

  useEffect(() => {
    close.current = onClose
  }, [onClose])

  // Opened near the bottom of the window, it would be cut off
  const top = position?.y
  useLayoutEffect(() => {
    const menu = ref.current
    if (menu && top !== undefined) {
      menu.style.top = `${Math.max(0, Math.min(top, window.innerHeight - menu.offsetHeight - 8))}px`
    }
  }, [top])

  useEffect(() => {
    const items = (): HTMLButtonElement[] =>
      Array.from(ref.current?.querySelectorAll('button:not(:disabled)') ?? [])
    items()[0]?.focus()

    const onPointerDown = (e: PointerEvent): void => {
      const trigger = ref.current?.parentElement
      if (trigger && !trigger.contains(e.target as Node)) close.current()
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close.current()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const list = items()
      const index = list.indexOf(document.activeElement as HTMLButtonElement)
      const delta = e.key === 'ArrowDown' ? 1 : -1
      list[(index + delta + list.length) % list.length]?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <ul
      ref={ref}
      role="menu"
      aria-label={label}
      style={position && { left: position.x }}
      className={`${position ? 'fixed' : 'absolute top-full right-0 mt-2'} z-30 w-menu rounded-xl border
        border-border bg-surface py-1 shadow-lg`}
    >
      {entries.map((entry, i) =>
        entry === 'separator' ? (
          <li key={`sep-${i}`} role="separator" className="mx-3 my-1.5 border-t border-border" />
        ) : (
          <li key={entry.label} role="none">
            <button
              role="menuitem"
              disabled={entry.disabled}
              onClick={() => {
                onClose()
                entry.onSelect()
              }}
              className="flex h-menu-item w-full items-center px-3.5 text-left text-13 text-fg
                hover:bg-row-hover focus:bg-row-hover focus:outline-none disabled:opacity-40"
            >
              <span className="flex-1 truncate">{entry.label}</span>
              {entry.shortcut && (
                <span className="text-faint">{formatShortcut(entry.shortcut)}</span>
              )}
            </button>
          </li>
        )
      )}
    </ul>
  )
}
