import { useEffect, useRef, useState } from 'react'

type Props = {
  title: React.ReactNode
  submitLabel: string
  danger?: boolean
  canSubmit?: boolean
  failedMessage: string
  /** Returns whether it worked: the dialog closes, or stays open showing `failedMessage`. */
  onSubmit: () => Promise<boolean>
  onClose: () => void
  children: React.ReactNode
}

/** Small modal with a title, its content, and cancel/submit buttons. */
export default function FormDialog({
  title,
  submitLabel,
  danger = false,
  canSubmit = true,
  failedMessage,
  onSubmit,
  onClose,
  children
}: Props): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    if (!canSubmit || saving) {
      return
    }

    setSaving(true)
    setFailed(false)
    const done = await onSubmit()
    setSaving(false)
    if (done) {
      onClose()
    } else {
      setFailed(true)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="form-dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-auto w-full max-w-md rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl
        backdrop:bg-black/60"
    >
      <form onSubmit={handleSubmit}>
        <h2
          id="form-dialog-title"
          className="border-b border-border px-4 py-3 text-sm font-semibold wrap-anywhere"
        >
          {title}
        </h2>

        <div className="flex flex-col gap-3 px-4 py-4 text-sm">
          {children}
          {failed && (
            <p role="alert" className="text-xs text-red">
              {failedMessage}
            </p>
          )}
        </div>

        <div className="flex justify-between border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-6 py-1.5 text-sm text-fg hover:bg-row-hover
              focus-visible:outline-2 focus-visible:outline-focus"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit || saving}
            data-danger={danger}
            className="rounded-md bg-btn px-6 py-1.5 text-sm font-semibold text-white hover:bg-btn-hover
              active:bg-btn-active disabled:opacity-50 disabled:hover:bg-btn
              data-[danger=true]:border data-[danger=true]:border-red data-[danger=true]:bg-transparent
              data-[danger=true]:text-red data-[danger=true]:hover:bg-red/10
              focus-visible:outline-2 focus-visible:outline-focus"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
