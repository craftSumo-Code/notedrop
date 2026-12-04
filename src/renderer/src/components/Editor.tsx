import { useState } from 'react'
import {
  ArrowCounterClockwiseIcon,
  NotebookIcon,
  CaretDownIcon,
  StarIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Note, NoteChanges, Notebook, Tag } from '../../../shared/types'
import { formatDate } from '../lib/formatDate'
import Preview from './Preview'

type View = 'editor' | 'preview' | 'split'

const views: { id: View; label: string }[] = [
  { id: 'editor', label: 'Editor' },
  { id: 'preview', label: 'Vista previa' },
  { id: 'split', label: 'Dividido' }
]

const iconBtn =
  'rounded-md p-1.5 text-muted hover:bg-row-hover hover:text-fg active:bg-row-active focus-visible:outline-2 focus-visible:outline-focus'

type MenuKind = 'notebook' | 'tag'

type MenuProps = {
  items: { id: string; name: string }[]
  selectedId?: string
  onPick: (id: string) => void
}

function Menu({ items, selectedId, onPick }: MenuProps): React.JSX.Element {
  return (
    <ul
      role="menu"
      className="absolute top-full left-0 z-10 mt-1 min-w-40 rounded-md border border-border bg-surface p-1 shadow-lg"
    >
      {items.map((item) => (
        <li key={item.id} role="none">
          <button
            role="menuitem"
            data-selected={item.id === selectedId}
            onClick={() => onPick(item.id)}
            className="block w-full truncate rounded px-2 py-1 text-left text-xs text-fg hover:bg-row-hover data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg"
          >
            {item.name}
          </button>
        </li>
      ))}
    </ul>
  )
}

type Props = {
  note: Note | undefined
  notebooks: Notebook[]
  tags: Tag[]
  onChange: (changes: Partial<NoteChanges>) => void
  onMove: (notebookId: string) => void
  onAddTag: (tagId: string) => void
  onRemoveTag: (tagId: string) => void
  onToggleFavorite: () => void
  onTrash: () => void
  onRestore: () => void
}

export default function Editor({
  note,
  notebooks,
  tags,
  onChange,
  onMove,
  onAddTag,
  onRemoveTag,
  onToggleFavorite,
  onTrash,
  onRestore
}: Props): React.JSX.Element {
  const [view, setView] = useState<View>('editor')
  const [menu, setMenu] = useState<{ noteId: string; kind: MenuKind } | null>(null)

  if (!note) {
    return <div className="flex h-full items-center justify-center text-faint">Elegí una nota</div>
  }

  const openMenu = menu && menu.noteId === note.id ? menu.kind : null
  const toggle = (kind: MenuKind): void => {
    setMenu(openMenu === kind ? null : { noteId: note.id, kind })
  }
  const available = tags.filter((t) => !note.tags.some((nt) => nt.id === t.id))

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-border px-6 py-2.5">
        <div className="relative flex min-w-0">
          <button
            title="Cambiar notebook"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'notebook'}
            onClick={() => toggle('notebook')}
            className={`${iconBtn} flex min-w-0 items-center gap-1.5 text-xs`}
          >
            <NotebookIcon size={14} className="shrink-0" />
            <span className="truncate">{note.notebook}</span>
            <CaretDownIcon size={12} className="shrink-0" />
          </button>
          {openMenu === 'notebook' && (
            <Menu
              items={notebooks}
              selectedId={note.notebookId}
              onPick={(id) => {
                setMenu(null)
                if (id !== note.notebookId) onMove(id)
              }}
            />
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

        <button
          className={`${iconBtn} shrink-0`}
          title="Favorita"
          aria-pressed={note.favorite}
          onClick={onToggleFavorite}
        >
          <StarIcon weight={note.favorite ? 'fill' : 'regular'} />
        </button>
        {note.deletedAt === null ? (
          <button className={`${iconBtn} shrink-0`} title="Mover a la papelera" onClick={onTrash}>
            <TrashIcon />
          </button>
        ) : (
          <button className={`${iconBtn} shrink-0`} title="Restaurar" onClick={onRestore}>
            <ArrowCounterClockwiseIcon />
          </button>
        )}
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
          {note.tags.map((tag) => (
            <span
              key={tag.id}
              className="flex items-center gap-1 rounded-full bg-row-selected py-0.5 pr-1 pl-2 text-accent-300"
            >
              {tag.name}
              <button
                type="button"
                title="Quitar etiqueta"
                aria-label={`Quitar ${tag.name}`}
                onClick={() => onRemoveTag(tag.id)}
                className="hover:text-fg"
              >
                ×
              </button>
            </span>
          ))}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'tag'}
              disabled={available.length === 0}
              onClick={() => toggle('tag')}
              className="hover:text-fg disabled:opacity-50"
            >
              + etiqueta
            </button>
            {openMenu === 'tag' && (
              <Menu
                items={available}
                onPick={(id) => {
                  setMenu(null)
                  onAddTag(id)
                }}
              />
            )}
          </div>
          <span>· Editado {formatDate(note.updatedAt)}</span>
        </div>
        <div className={view === 'split' ? 'grid grid-cols-2 gap-6' : undefined}>
          {view !== 'preview' && (
            <textarea
              key={`body-${note.id}`}
              defaultValue={note.body}
              aria-label="Texto de la nota"
              onChange={(e) => onChange({ body: e.target.value })}
              className="h-[60vh] w-full resize-none bg-transparent font-mono text-[13px] leading-[22px] text-fg outline-none"
            />
          )}
          {view !== 'editor' && <Preview body={note.body} />}
        </div>
      </div>
    </div>
  )
}
