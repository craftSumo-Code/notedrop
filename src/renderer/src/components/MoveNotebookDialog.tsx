import { useEffect, useRef, useState } from 'react'
import { BookOpenIcon, MagnifyingGlassIcon } from '@phosphor-icons/react'
import type { Notebook } from '../../../shared/types'
import { flattenTree, subtreeIds } from '../lib/notebooks'
import { notebookIcon } from '../lib/notebookIcons'
import NotebookIcon from './NotebookIcon'

const ROOT = 'root'

type Props = {
  notebook: Notebook
  notebooks: Notebook[]
  onMove: (parentId: string | null) => Promise<boolean>
  onClose: () => void
}

export default function MoveNotebookDialog({
  notebook,
  notebooks,
  onMove,
  onClose
}: Props): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialogRef.current?.showModal()
    inputRef.current?.focus()
  }, [])

  // A notebook can't go inside itself or one of its children
  const entries = flattenTree(notebooks, subtreeIds(notebooks, notebook.id))
  const search = query.trim().toLowerCase()
  const visible = search
    ? entries.filter((e) => e.notebook.name.toLowerCase().includes(search))
    : entries
  const showRoot = !search || 'raíz'.includes(search)
  const currentParent = notebook.parentId ?? ROOT

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    if (!target || saving) {
      return
    }

    setSaving(true)
    const moved = await onMove(target === ROOT ? null : target)
    setSaving(false)
    if (moved) {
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

  const option = (id: string, label: string, depth: number, isRoot = false): React.JSX.Element => {
    const isCurrent = id === currentParent
    const OptionIcon = isRoot
      ? BookOpenIcon
      : notebookIcon(notebooks.find((nb) => nb.id === id)?.icon ?? null)
    return (
      <label
        key={id}
        style={{ paddingLeft: 12 + depth * 14 }}
        data-checked={target === id}
        data-current={isCurrent}
        className="flex h-row cursor-pointer items-center gap-2 pr-3 text-sm text-fg hover:bg-row-hover
          data-[checked=true]:bg-row-selected data-[checked=true]:text-row-selected-fg
          data-[current=true]:cursor-default data-[current=true]:opacity-50
          has-focus-visible:outline-2 has-focus-visible:outline-focus"
      >
        <input
          type="radio"
          name="target"
          value={id}
          aria-label={isRoot ? 'Raíz' : label}
          checked={target === id}
          disabled={isCurrent}
          onChange={() => {
            setTarget(id)
            setFailed(false)
          }}
          className="sr-only"
        />
        <OptionIcon size={16} className="shrink-0 text-muted" />
        <span className="flex-1 truncate">{label}</span>
        {isCurrent && <span className="text-2xs text-faint">Actual</span>}
      </label>
    )
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="move-notebook-title"
      onCancel={handleCancel}
      onClick={handleBackdrop}
      className="m-auto w-full max-w-lg rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl
        backdrop:bg-black/60"
    >
      <form onSubmit={handleSubmit}>
        <h2
          id="move-notebook-title"
          className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold"
        >
          <NotebookIcon icon={notebook.icon} className="shrink-0 text-muted" />
          <span>
            Mover <span className="text-accent-300">{notebook.name}</span>
          </span>
        </h2>

        <div className="flex flex-col gap-3 px-4 py-4">
          <div className="relative">
            <MagnifyingGlassIcon
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
            />
            <input
              ref={inputRef}
              type="search"
              aria-label="Buscar notebook"
              placeholder="Buscar notebook"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-md border border-border bg-bg py-2 pr-3 pl-8 text-sm text-fg
                outline-none placeholder:text-faint focus:border-focus"
            />
          </div>

          <fieldset className="flex flex-col">
            <legend className="mb-2 text-xs font-semibold text-muted">Mover a</legend>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-border bg-bg py-1">
              {showRoot && option(ROOT, 'Raíz (sin notebook padre)', 0, true)}
              {visible.map((e) => option(e.notebook.id, e.notebook.name, search ? 0 : e.depth + 1))}
              {!showRoot && visible.length === 0 && (
                <p className="px-3 py-2 text-sm text-faint">No hay notebooks con ese nombre.</p>
              )}
            </div>
          </fieldset>

          {failed && (
            <p role="alert" className="text-xs text-red">
              No se pudo mover el notebook.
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
            disabled={!target || saving}
            className="rounded-md bg-btn px-6 py-1.5 text-sm font-semibold text-white hover:bg-btn-hover
              active:bg-btn-active disabled:opacity-50 disabled:hover:bg-btn
              focus-visible:outline-2 focus-visible:outline-focus"
          >
            Mover
          </button>
        </div>
      </form>
    </dialog>
  )
}
