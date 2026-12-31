import { useEffect, useRef, useState } from 'react'
import { BookIcon, KanbanIcon, TagIcon } from '@phosphor-icons/react'
import { notebookTemplates } from '../../../shared/notebookTemplates'
import { templateParts } from '../lib/board'
import { notebookIcon } from '../lib/notebookIcons'

const EMPTY = 'empty'

type Props = {
  parentName?: string
  /** The template chosen when it opens; an empty notebook without it. */
  templateId?: string
  onCreate: (name: string, templateId?: string) => Promise<boolean>
  onClose: () => void
}

type OptionProps = {
  value: string
  checked: boolean
  onSelect: (value: string) => void
  children: React.ReactNode
}

function Option({ value, checked, onSelect, children }: OptionProps): React.JSX.Element {
  return (
    <label
      data-checked={checked}
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-3
        hover:bg-row-hover data-[checked=true]:border-accent-400 data-[checked=true]:bg-row-selected
        has-focus-visible:outline-2 has-focus-visible:outline-focus"
    >
      <input
        type="radio"
        name="start"
        value={value}
        checked={checked}
        onChange={() => onSelect(value)}
        className="mt-1 accent-accent-400"
      />
      <span className="flex min-w-0 flex-col gap-1">{children}</span>
    </label>
  )
}

export default function NewNotebookDialog({
  parentName,
  templateId,
  onCreate,
  onClose
}: Props): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [start, setStart] = useState(templateId ?? EMPTY)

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
    const created = await onCreate(name, start === EMPTY ? undefined : start)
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
        backdrop:bg-backdrop"
    >
      <form onSubmit={handleSubmit}>
        <h2
          id="new-notebook-title"
          className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold"
        >
          <BookIcon className="shrink-0 text-muted" />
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
            <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
              <Option value={EMPTY} checked={start === EMPTY} onSelect={setStart}>
                <span className="text-sm font-semibold">Notebook vacío</span>
                <span className="text-xs text-muted">Un notebook sin nada adentro.</span>
              </Option>

              {notebookTemplates.map((template) => {
                const TemplateIcon = notebookIcon(template.icon)
                const PartsIcon = template.board ? KanbanIcon : BookIcon
                return (
                  <Option
                    key={template.id}
                    value={template.id}
                    checked={start === template.id}
                    onSelect={setStart}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <TemplateIcon size={16} className="shrink-0 text-accent-300" />
                      {template.name}
                    </span>
                    <span className="text-xs text-muted">{template.description}</span>
                    <span className="flex items-start gap-1.5 text-xs text-muted">
                      <PartsIcon size={12} className="mt-0.5 shrink-0" />
                      <span>{templateParts(template).join(' · ')}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <TagIcon size={12} className="shrink-0 text-muted" />
                      {template.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-border px-2 text-2xs text-muted"
                        >
                          {tag}
                        </span>
                      ))}
                    </span>
                  </Option>
                )
              })}
            </div>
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
