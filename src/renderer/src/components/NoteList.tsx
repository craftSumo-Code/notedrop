import { MagnifyingGlassIcon, NotePencilIcon } from '@phosphor-icons/react'
import type { Note } from '../../../shared/types'
import { formatDate } from '../lib/formatDate'

type Props = {
  title: string
  notes: Note[]
  selectedId: string | null
  onSelect: (id: string) => void
  onCreate: () => void
}

export default function NoteList({
  title,
  notes,
  selectedId,
  onSelect,
  onCreate
}: Props): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-col gap-2.5 border-b border-border px-4 pt-3.5 pb-3">
        <div className="flex items-center">
          <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
          <button
            className="rounded-md bg-btn p-1.5 text-white hover:bg-btn-hover active:bg-btn-active
              focus-visible:outline-2 focus-visible:outline-focus"
            title="Nueva nota"
            onClick={onCreate}
          >
            <NotePencilIcon />
          </button>
        </div>
        <label
          className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-faint
          focus-within:border-focus"
        >
          <MagnifyingGlassIcon size={14} />
          <input
            placeholder="Buscar notas…"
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
