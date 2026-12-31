import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Robot from './Robot'

type Props = {
  /** Text the field starts with, when a request is being edited. */
  initialPrompt?: string
  submitLabel?: string
  label?: string
  placeholder?: string
  /** Beside the buttons: what happens on submit. */
  hint?: string
  /** What it says when `onSubmit` rejects. */
  failure?: string
  /** Rejects when the request could not be saved. */
  onSubmit: (prompt: string) => Promise<void>
  onCancel: () => void
  /** The box changes the height of the editor's content each time it is drawn. */
  onRender?: () => void
}

export default function RequestBox({
  initialPrompt = '',
  submitLabel = 'Agregar',
  label = '¿Qué hacemos con este párrafo?',
  placeholder,
  hint = 'Queda en borrador, todavía no se envía.',
  failure = 'No se pudo guardar el pedido. Tu texto sigue aquí.',
  onSubmit,
  onCancel,
  onRender
}: Props): React.JSX.Element {
  const [prompt, setPrompt] = useState(initialPrompt)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const empty = !prompt.trim()

  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' })
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    onRender?.()
  })

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    if (empty || saving) return

    setSaving(true)
    setFailed(false)
    try {
      await onSubmit(prompt)
    } catch {
      setFailed(true)
    }
    setSaving(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
    e.preventDefault()
    e.stopPropagation()
    onCancel()
  }

  // A press on the box itself must not take the focus away from the field
  const keepFocus = (e: React.MouseEvent): void => {
    if (!(e.target as Element).closest('input, button')) {
      e.preventDefault()
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      onMouseDown={keepFocus}
      className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-agent-700 bg-surface p-3.5 font-sans
        text-sm leading-[1.4] whitespace-normal text-fg [overflow-wrap:normal]"
    >
      <label
        htmlFor={inputId}
        className="flex items-center gap-1.5 text-13 font-semibold text-strong"
      >
        <Robot state="still" size={21} />
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        value={prompt}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setPrompt(e.target.value)
          setFailed(false)
        }}
        className="h-10 w-full rounded-lg border border-agent-400 bg-bg px-3 text-sm text-strong outline-none
          focus-visible:outline-2 focus-visible:outline-focus"
      />
      {failed && (
        <p role="alert" className="text-xs text-red">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-36 flex-1 text-xs text-muted">{hint}</span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-[34px] rounded-md border border-btn-outline px-3.5 text-13 font-medium text-fg
              hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-focus"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={empty || saving}
            className="h-[34px] rounded-md bg-agent-500 px-4 text-13 font-semibold text-agent-500-fg
              focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
