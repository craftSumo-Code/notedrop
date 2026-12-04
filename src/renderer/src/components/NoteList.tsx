import { useState } from 'react'
import { MagnifyingGlassIcon, NotePencilIcon, TrashIcon } from '@phosphor-icons/react'
import type { Note } from '../../../shared/types'
import { formatDate } from '../lib/formatDate'

const primaryBtn =
  'rounded-md bg-btn p-1.5 text-white hover:bg-btn-hover active:bg-btn-active focus-visible:outline-2 focus-visible:outline-focus'

const textBtn = 'rounded px-1.5 py-0.5 text-muted hover:bg-row-hover hover:text-fg'

type EmptyTrashProps = { onConfirm: () => void }

function EmptyTrash({ onConfirm }: EmptyTrashProps): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)

  const confirm = (): void => {
    setConfirming(false)
    onConfirm()
  }

  if (!confirming) {
    return (
      <button className={primaryBtn} title="Vaciar papelera" onClick={() => setConfirming(true)}>
        <TrashIcon />
      </button>
    )
  }

  return (
    <div className="flex items-center gap-1 text-xs">
      <span className="text-muted">¿Borrar para siempre?</span>
      <button className={textBtn} onClick={confirm}>
        Borrar
      </button>
      <button className={textBtn} onClick={() => setConfirming(false)}>
        Cancelar
      </button>
    </div>
  )
}

type Props = {
  title: string
  notes: Note[]
  selectedId: string | null
  query: string
  onSearch: (query: string) => void
  onSelect: (id: string) => void
  onCreate: () => void
  onEmptyTrash?: () => void
}

export default function NoteList({
  title,
  notes,
  selectedId,
  query,
  onSearch,
  onSelect,
  onCreate,
  onEmptyTrash
}: Props): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-col gap-2.5 border-b border-border px-4 pt-3.5 pb-3">
        <div className="flex items-center">
          <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
          {onEmptyTrash ? (
            <EmptyTrash onConfirm={onEmptyTrash} />
          ) : (
            <button className={primaryBtn} title="Nueva nota" onClick={onCreate}>
              <NotePencilIcon />
            </button>
          )}
        </div>
        <label
          className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-faint
          focus-within:border-focus"
        >
          <MagnifyingGlassIcon size={14} />
          <input
            aria-label="Buscar notas"
            placeholder="Buscar notas…"
            value={query}
            onChange={(e) => onSearch(e.target.value)}
            className="w-full bg-transparent text-xs text-fg placeholder:text-faint outline-none"
          />
        </label>
      </header>

      <ul className="flex-1 overflow-y-auto">
        {notes.map((note) => (
          <li key={note.id}>
            <button
              onClick={() => onSelect(note.id)}
              data-selected={note.id === selectedId}
              className="flex w-full flex-col gap-1.5 border-b border-border px-4 py-3.5 text-left
                hover:bg-row-hover active:bg-row-active data-[selected=true]:bg-row-selected
                focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <span className="truncate text-sm font-semibold">{note.title || 'Sin título'}</span>
              <span className="line-clamp-2 text-xs leading-[18px] text-muted">{note.body}</span>
              <span className="flex gap-1.5 text-[11px]">
                <span className="text-accent-300">{note.notebook}</span>
                <span className="text-faint">· {formatDate(note.updatedAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
