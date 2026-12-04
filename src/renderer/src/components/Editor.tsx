import { useState } from 'react'
import { NotebookIcon, CaretDownIcon, StarIcon, TrashIcon } from '@phosphor-icons/react'
import type { Note, NoteChanges, Notebook } from '../../../shared/types'
import { formatDate } from '../lib/formatDate'

type View = 'editor' | 'preview' | 'split'

const views: { id: View; label: string }[] = [
  { id: 'editor', label: 'Editor' },
  { id: 'preview', label: 'Vista previa' },
  { id: 'split', label: 'Dividido' }
]

const iconBtn =
  'rounded-md p-1.5 text-muted hover:bg-row-hover hover:text-fg active:bg-row-active focus-visible:outline-2 focus-visible:outline-focus'

type Props = {
  note: Note | undefined
  notebooks: Notebook[]
  onChange: (changes: Partial<NoteChanges>) => void
  onMove: (notebookId: string) => void
}

export default function Editor({ note, notebooks, onChange, onMove }: Props): React.JSX.Element {
  const [view, setView] = useState<View>('editor')
  const [menuFor, setMenuFor] = useState<string | null>(null)

  if (!note) {
    return <div className="flex h-full items-center justify-center text-faint">Elegí una nota</div>
  }

  const menuOpen = menuFor === note.id

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-border px-6 py-2.5">
        <div className="relative flex min-w-0">
          <button
            title="Cambiar notebook"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuFor(menuOpen ? null : note.id)}
            className={`${iconBtn} flex min-w-0 items-center gap-1.5 text-xs`}
          >
            <NotebookIcon size={14} className="shrink-0" />
            <span className="truncate">{note.notebook}</span>
            <CaretDownIcon size={12} className="shrink-0" />
          </button>
          {menuOpen && (
            <ul
              role="menu"
              className="absolute top-full left-0 z-10 mt-1 min-w-40 rounded-md border border-border bg-surface p-1 shadow-lg"
            >
              {notebooks.map((nb) => (
                <li key={nb.id} role="none">
                  <button
                    role="menuitem"
                    data-selected={nb.id === note.notebookId}
                    onClick={() => {
                      setMenuFor(null)
                      if (nb.id !== note.notebookId) onMove(nb.id)
                    }}
                    className="block w-full truncate rounded px-2 py-1 text-left text-xs text-fg hover:bg-row-hover data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg"
                  >
                    {nb.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex-1" />

        <div className="flex shrink-0 gap-0.5 rounded-md bg-surface p-0.5">
          {views.map((v) => (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              data-selected={view === v.id}
              className="rounded px-2.5 py-1 text-xs whitespace-nowrap text-muted hover:text-fg
                data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg"
            >
              {v.label}
            </button>
          ))}
        </div>

        <button className={`${iconBtn} shrink-0`} title="Favorita">
          <StarIcon />
        </button>
        <button className={`${iconBtn} shrink-0`} title="Mover a la papelera">
          <TrashIcon />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-12 py-8">
        <input
          key={`title-${note.id}`}
          defaultValue={note.title}
          aria-label="Título"
          placeholder="Sin título"
          onChange={(e) => onChange({ title: e.target.value })}
          className="w-full bg-transparent text-[26px] font-bold text-fg outline-none"
        />
        <div className="mt-2 mb-4 flex items-center gap-1.5 border-b border-border pb-4 text-[11px] text-faint">
          <span className="rounded-full bg-row-selected px-2 py-0.5 text-accent-300">electron</span>
          <button className="hover:text-fg">+ etiqueta</button>
          <span>· Editado {formatDate(note.updatedAt)}</span>
        </div>
        <textarea
          key={`body-${note.id}`}
          defaultValue={note.body}
          aria-label="Texto de la nota"
          onChange={(e) => onChange({ body: e.target.value })}
          className="h-[60vh] w-full resize-none bg-transparent font-mono text-[13px] leading-[22px] text-fg outline-none"
        />
      </div>
    </div>
  )
}
