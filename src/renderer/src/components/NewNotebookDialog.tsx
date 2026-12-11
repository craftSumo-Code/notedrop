import { useEffect, useRef, useState } from 'react'
import { NotebookIcon } from '@phosphor-icons/react'

type Props = {
  parentName?: string
  onCreate: (name: string) => Promise<boolean>
  onClose: () => void
}

export default function NewNotebookDialog({
  parentName,
  onCreate,
  onClose
}: Props): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialogRef.current?.showModal()
    inputRef.current?.focus()
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    if (!name.trim() || saving) {
      return
    }

    setSaving(true)
    const created = await onCreate(name)
    setSaving(false)
    if (created) {
      onClose()
    } else {
      setFailed(true)
    }
  }

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>): void => {
    e.preventDefault()
    onClose()
  }

  const handleBackdrop = (e: React.MouseEvent<HTMLDialogElement>): void => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="new-notebook-title"
      onCancel={handleCancel}
      onClick={handleBackdrop}
      className="m-auto w-full max-w-lg rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl
        backdrop:bg-black/60"
    >
      <form onSubmit={handleSubmit}>
        <h2
          id="new-notebook-title"
          className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold"
        >
          <NotebookIcon className="shrink-0 text-muted" />
          <span>
            Nuevo notebook
            {parentName && (
              <>
                {' en '}
                <span className="text-accent-300">{parentName}</span>
              </>
            )}
          </span>
        </h2>

        <div className="flex flex-col gap-3 px-4 py-4">
          <input
            ref={inputRef}
            aria-label="Nombre del notebook"
            placeholder="Nombre del notebook"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setFailed(false)
            }}
            className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none
              placeholder:text-faint focus:border-focus"
          />
          {failed && (
            <p role="alert" className="text-xs text-red">
              No se pudo crear el notebook.
            </p>
          )}

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold text-muted">Empezar desde</legend>
            <label
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-accent-400
                bg-row-selected px-3 py-3"
            >
              <input
                type="radio"
                name="start"
                value="empty"
                defaultChecked
                className="mt-1 accent-accent-400"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">Notebook vacío</span>
                <span className="text-xs text-muted">Un notebook sin nada adentro.</span>
              </span>
            </label>
          </fieldset>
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
            disabled={!name.trim() || saving}
            className="rounded-md bg-btn px-6 py-1.5 text-sm font-semibold text-white hover:bg-btn-hover
              active:bg-btn-active disabled:opacity-50 disabled:hover:bg-btn
              focus-visible:outline-2 focus-visible:outline-focus"
          >
            Crear
          </button>
        </div>
      </form>
    </dialog>
  )
}
