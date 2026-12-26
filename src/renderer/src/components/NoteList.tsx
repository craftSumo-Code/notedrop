import { useState } from 'react'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookIcon,
  CheckIcon,
  FunnelIcon,
  NotePencilIcon,
  SidebarSimpleIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Note, Notebook } from '../../../shared/types'
import { formatDate } from '../lib/formatDate'
import { pathTo } from '../lib/notebooks'
import Tooltip from './Tooltip'
import Robot from './agents/Robot'
import { badgeLabel } from '../lib/agentViews'
import type { NoteBadge } from '../lib/agentViews'
import { sortLabels } from '../lib/sort'
import type { Sort, SortField } from '../lib/sort'
import { countTasks } from '../lib/tasks'

const iconBtn =
  'flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-row-hover hover:text-fg active:bg-row-active focus-visible:outline-2 focus-visible:outline-focus'

const isMac = navigator.userAgent.includes('Mac')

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
      <Tooltip label="Vaciar papelera" align="end">
        <button
          className={iconBtn}
          aria-label="Vaciar papelera"
          onClick={() => setConfirming(true)}
        >
          <TrashIcon size={20} />
        </button>
      </Tooltip>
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

type SortChipProps = { sort: Sort; onSort: (field: SortField) => void }

function SortChip({ sort, onSort }: SortChipProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const Arrow = sort.dir === 'asc' ? ArrowUpIcon : ArrowDownIcon
  const dirLabel = sort.dir === 'asc' ? 'ascendente' : 'descendente'

  return (
    <div className="relative self-start">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Ordenar: ${sortLabels[sort.field]}, ${dirLabel}`}
        onClick={() => setOpen((v) => !v)}
        className="flex h-chip items-center gap-1 rounded-md border border-border px-2 text-2xs text-fg
          hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-focus"
      >
        {sortLabels[sort.field]}
        <Arrow size={10} weight="bold" />
      </button>
      {open && (
        <ul
          role="menu"
          className="absolute top-full left-0 z-20 mt-1 min-w-44 rounded-xl border border-border bg-surface p-1 shadow-lg"
        >
          {(Object.keys(sortLabels) as SortField[]).map((field) => (
            <li key={field} role="none">
              <button
                role="menuitemradio"
                aria-checked={sort.field === field}
                onClick={() => {
                  setOpen(false)
                  onSort(field)
                }}
                className="flex h-menu-item w-full items-center gap-2 rounded-sm px-2 text-left text-13 text-fg hover:bg-row-hover"
              >
                <CheckIcon
                  size={12}
                  className={sort.field === field ? 'shrink-0' : 'invisible shrink-0'}
                />
                <span className="flex-1">{sortLabels[field]}</span>
                {sort.field === field && <Arrow size={12} className="text-muted" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Badge({ badge }: { badge: NoteBadge | undefined }): React.JSX.Element | null {
  if (!badge) return null

  const state = badge.view === 'drafts' ? 'still' : badge.summarizing ? 'working' : 'blink'
  return (
    <span className="-my-0.5 flex items-center gap-1 font-medium text-agent-300">
      <Robot state={state} size={19} />
      {badgeLabel(badge)}
    </span>
  )
}

type NotebookPathProps = { notebooks: Notebook[]; notebookId: string }

function NotebookPath({ notebooks, notebookId }: NotebookPathProps): React.JSX.Element | null {
  const path = pathTo(notebooks, notebookId)
  if (path.length === 0) {
    return null
  }

  return (
    <span className="-order-1 flex items-center gap-1 text-xs text-muted">
      <BookIcon size={12} className="shrink-0" />
      <span className="truncate">{path.map((nb) => nb.name).join(' / ')}</span>
    </span>
  )
}

function TaskProgress({ body }: { body: string }): React.JSX.Element | null {
  const { done, total } = countTasks(body)
  if (total === 0) {
    return null
  }

  return (
    <span className="relative flex items-center gap-2 text-xs text-muted">
      <span aria-hidden="true" className="h-1 w-20 overflow-hidden rounded-full bg-faint/40">
        <span
          className="block h-full bg-accent-400"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </span>
      <span>
        {done} de {total}
        <span className="sr-only"> tareas completadas</span>
      </span>
    </span>
  )
}

type Props = {
  title: string
  notes: Note[]
  /** Requests of each note that is not in the trash. */
  badges: ReadonlyMap<string, NoteBadge>
  notebooks: Notebook[]
  selectedId: string | null
  query: string
  onSearch: (query: string) => void
  onSelect: (id: string) => void
  onCreate: () => void
  sort: Sort
  onSort: (field: SortField) => void
  sidebarVisible: boolean
  onToggleSidebar: () => void
  onEmptyTrash?: () => void
}

export default function NoteList({
  title,
  notes,
  badges,
  notebooks,
  selectedId,
  query,
  onSearch,
  onSelect,
  onCreate,
  sort,
  onSort,
  sidebarVisible,
  onToggleSidebar,
  onEmptyTrash
}: Props): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <header className="drag flex flex-col gap-2 px-3.5 pb-2">
        <div
          className={`flex items-center gap-2 ${
            sidebarVisible ? 'h-list-header' : 'h-list-header-compact'
          } ${!sidebarVisible && isMac ? 'pl-15' : ''}`}
        >
          <Tooltip
            label={sidebarVisible ? 'Ocultar sidebar' : 'Mostrar sidebar'}
            shortcut="Mod+/"
            align="start"
          >
            <button
              className={iconBtn}
              aria-label="Alternar sidebar"
              aria-pressed={sidebarVisible}
              onClick={onToggleSidebar}
            >
              <SidebarSimpleIcon size={20} />
            </button>
          </Tooltip>
          <h2 className="flex-1 truncate text-center text-base font-semibold">{title}</h2>
          {onEmptyTrash ? (
            <EmptyTrash onConfirm={onEmptyTrash} />
          ) : (
            <Tooltip label="Nueva nota" shortcut="Mod+N" align="end">
              <button id="new-note" className={iconBtn} aria-label="Nueva nota" onClick={onCreate}>
                <NotePencilIcon size={20} />
              </button>
            </Tooltip>
          )}
        </div>
        <label
          className="flex h-input items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-faint
          focus-within:border-focus"
        >
          <FunnelIcon size={16} className="shrink-0" />
          <input
            aria-label="Buscar notas"
            placeholder="Filtrar"
            value={query}
            onChange={(e) => onSearch(e.target.value)}
            className="w-full bg-transparent text-sm text-fg placeholder:text-faint outline-none"
          />
        </label>
        <SortChip sort={sort} onSort={onSort} />
      </header>

      <ul className="flex-1 overflow-y-auto">
        {notes.map((note) => (
          <li key={note.id}>
            <button
              onClick={() => onSelect(note.id)}
              data-selected={note.id === selectedId}
              className="flex min-h-note-basic w-full flex-col justify-center gap-1 border-b border-border px-4 py-3 text-left
                hover:bg-row-hover active:bg-row-active data-[selected=true]:bg-row-selected
                focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <span className="truncate text-sm font-bold">{note.title || 'Sin título'}</span>
              <NotebookPath notebooks={notebooks} notebookId={note.notebookId} />
              <span className="flex items-center gap-2 text-xs">
                <span className="text-accent-300">{formatDate(note.updatedAt)}</span>
                <Badge badge={badges.get(note.id)} />
              </span>
              <TaskProgress body={note.body} />
              <span className="truncate text-sm text-muted">{note.body}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
