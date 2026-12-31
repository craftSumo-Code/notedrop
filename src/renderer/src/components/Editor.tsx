import { useEffect, useState } from 'react'
import {
  ArrowCounterClockwiseIcon,
  BookIcon,
  ClockIcon,
  NotePencilIcon,
  CaretDownIcon,
  DotsThreeVerticalIcon,
  ColumnsIcon,
  EyeIcon,
  PencilSimpleIcon,
  StarIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { noteStatuses } from '../../../shared/types'
import type {
  AgentRequest,
  Note,
  NoteChanges,
  NoteStatus,
  Notebook,
  Tag
} from '../../../shared/types'
import { statusLabels } from '../lib/status'
import StatusIcon from './StatusIcon'
import { formatDate } from '../lib/formatDate'
import Preview from './Preview'
import Tooltip from './Tooltip'
import MarkdownEditor from './MarkdownEditor'
import type { MarkdownEditorHandle } from './MarkdownEditor'
import DraftsBar from './agents/DraftsBar'
import WorkingBar from './agents/WorkingBar'
import { countWorking, draftSummary } from '../lib/agentViews'
import type { MarkReport } from '../lib/requestMarks'
import { draftsAfterTask, lockedLines, setTask } from '../lib/toggleTask'
import type { TaskPlace } from '../lib/toggleTask'
import ContextMenu from './ContextMenu'
import type { MenuEntry } from './ContextMenu'
import { ExpandButton, NavButtons } from './ToolbarButtons'
import type { NavProps } from './ToolbarButtons'
import { iconBtn } from '../lib/iconButton'

export type ViewMode = 'editor' | 'preview' | 'split'

const views: { id: ViewMode; label: string; icon: Icon }[] = [
  { id: 'editor', label: 'Editor', icon: PencilSimpleIcon },
  { id: 'split', label: 'Dividido', icon: ColumnsIcon },
  { id: 'preview', label: 'Vista previa', icon: EyeIcon }
]

type MenuKind = 'notebook' | 'tag' | 'more' | 'status'

const isMac = navigator.userAgent.includes('Mac')

function fullDate(timestamp: number): string {
  const d = new Date(timestamp)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

type InfoItemProps = { icon: Icon; label: string; value: string }

function InfoItem({ icon: IconCmp, label, value }: InfoItemProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-2.5">
      <IconCmp size={16} className="shrink-0 text-muted" />
      <div className="flex flex-col">
        <span className="text-[9px] tracking-wide text-faint uppercase">{label}</span>
        <span className="text-13 text-fg">{value}</span>
      </div>
    </div>
  )
}

type MenuProps = {
  items: { id: string; name: string }[]
  selectedId?: string
  onPick: (id: string) => void
  onClose: () => void
}

function Menu({ items, selectedId, onPick, onClose }: MenuProps): React.JSX.Element {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      // A dialog on top closes first
      if (document.querySelector('dialog[open]')) return
      e.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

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

type Props = NavProps & {
  titleRef: React.Ref<HTMLInputElement>
  textRef: React.RefObject<MarkdownEditorHandle | null>
  note: Note | undefined
  view: ViewMode
  onViewChange: (view: ViewMode) => void
  /** There are no notes at all, not even in the trash. */
  noNotes: boolean
  notebooks: Notebook[]
  tags: Tag[]
  requests: AgentRequest[]
  /** Drafts of each note that is not in the trash. */
  drafts: ReadonlyMap<string, number>
  /** Requests being worked on, of every note that is not in the trash. */
  working: number
  /** Whether one of them is a summary. */
  summarizing: boolean
  onCreateRequest: (noteId: string, line: number, original: string, prompt: string) => Promise<void>
  onWriteText: (noteId: string, line: number, idea: string) => Promise<void>
  onUpdateRequest: (id: string, prompt: string) => Promise<void>
  onRemoveRequest: (id: string) => Promise<void>
  onAcceptRequest: (id: string) => Promise<void>
  onDiscardRequest: (id: string) => Promise<void>
  onViewDrafts: () => void
  onSendAll: () => void
  onStopAll: () => Promise<void>
  onChange: (changes: Partial<NoteChanges>, marks?: MarkReport[]) => void
  onMove: (notebookId: string) => void
  onAddTag: (tagId: string) => void
  onRemoveTag: (tagId: string) => void
  onToggleFavorite: () => void
  onTrash: () => void
  onRestore: () => void
  onDuplicate: () => void
  onSetStatus: (status: NoteStatus) => void
  expanded: boolean
  onToggleExpand: () => void
}

export default function Editor({
  titleRef,
  textRef,
  note,
  noNotes,
  view,
  onViewChange,
  notebooks,
  tags,
  requests,
  drafts,
  working,
  summarizing,
  onCreateRequest,
  onWriteText,
  onUpdateRequest,
  onRemoveRequest,
  onAcceptRequest,
  onDiscardRequest,
  onViewDrafts,
  onSendAll,
  onStopAll,
  onChange,
  onMove,
  onAddTag,
  onRemoveTag,
  onToggleFavorite,
  onTrash,
  onRestore,
  onDuplicate,
  onSetStatus,
  expanded,
  onToggleExpand,
  canBack,
  canForward,
  onBack,
  onForward
}: Props): React.JSX.Element {
  const [menu, setMenu] = useState<{ noteId: string; kind: MenuKind } | null>(null)

  if (!note) {
    return (
      <div className="flex h-full items-center justify-center text-faint">
        {noNotes ? 'No hay notas. Creá una con el botón Nueva nota.' : 'Elegí una nota'}
      </div>
    )
  }

  const openMenu = menu && menu.noteId === note.id ? menu.kind : null
  const toggle = (kind: MenuKind): void => {
    setMenu(openMenu === kind ? null : { noteId: note.id, kind })
  }
  const closeMenu = (): void => setMenu(null)
  const copy = (text: string): void => {
    window.api.clipboard.writeText(text).catch(() => {
      // Clipboard not available: nothing to copy
    })
  }
  const moreEntries: MenuEntry[] = [
    { label: 'Mover a notebook…', onSelect: () => setMenu({ noteId: note.id, kind: 'notebook' }) },
    { label: 'Duplicar', onSelect: onDuplicate },
    'separator',
    { label: 'Copiar ID de nota', onSelect: () => copy(note.id) },
    { label: 'Copiar como Markdown', onSelect: () => copy(note.body) },
    'separator',
    note.deletedAt === null
      ? { label: 'Mover a la papelera', onSelect: onTrash }
      : { label: 'Restaurar', onSelect: onRestore },
    'separator',
    {
      label: 'Exportar como Markdown…',
      onSelect: () => {
        window.api.notes.exportMarkdown(note.title, note.body).catch(() => {
          // Export failed or was cancelled
        })
      }
    }
  ]
  const available = tags.filter((t) => !note.tags.some((nt) => nt.id === t.id))
  const pendingRequests = requests.filter(
    (r) => r.noteId === note.id && r.status !== 'accepted' && r.status !== 'discarded'
  )
  const toggleTask = (place: TaskPlace, done: boolean): void => {
    // With the editor on screen the change goes through it, so it can be undone there
    if (view === 'split') {
      textRef.current?.editText((text) => setTask(text, place, done))
      return
    }
    const body = setTask(note.body, place, done)
    if (body === note.body) return
    onChange({ body }, draftsAfterTask(note.body, body, place, pendingRequests))
  }
  const withBars = view !== 'preview' && note.deletedAt === null
  const summary = withBars ? draftSummary(drafts, note.id) : null

  return (
    <div className="flex h-full flex-col">
      <header
        className={`drag grid h-toolbar shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 ${
          expanded && isMac ? 'pl-20' : ''
        }`}
      >
        <div className="flex items-center gap-1 justify-self-start">
          <ExpandButton expanded={expanded} onToggle={onToggleExpand} />
          <NavButtons
            canBack={canBack}
            canForward={canForward}
            onBack={onBack}
            onForward={onForward}
          />
        </div>

        <div className="flex h-button shrink-0 rounded-lg border border-border">
          {views.map((v) => (
            <Tooltip key={v.id} label={v.label}>
              <button
                aria-label={v.label}
                onClick={() => onViewChange(v.id)}
                data-selected={view === v.id}
                className="flex w-11 items-center justify-center rounded-md text-muted hover:text-fg
                data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg
                focus-visible:outline-2 focus-visible:outline-focus"
              >
                <v.icon size={20} />
              </button>
            </Tooltip>
          ))}
        </div>

        <div className="flex items-center gap-1 justify-self-end">
          <Tooltip label="Favorita" align="end">
            <button
              className={`${iconBtn} shrink-0`}
              aria-label="Favorita"
              aria-pressed={note.favorite}
              onClick={onToggleFavorite}
            >
              <StarIcon size={20} weight={note.favorite ? 'fill' : 'regular'} />
            </button>
          </Tooltip>
          {note.deletedAt === null ? (
            <Tooltip label="Mover a la papelera" align="end">
              <button
                className={`${iconBtn} shrink-0`}
                aria-label="Mover a la papelera"
                onClick={onTrash}
              >
                <TrashIcon size={20} />
              </button>
            </Tooltip>
          ) : (
            <Tooltip label="Restaurar" align="end">
              <button className={`${iconBtn} shrink-0`} aria-label="Restaurar" onClick={onRestore}>
                <ArrowCounterClockwiseIcon size={20} />
              </button>
            </Tooltip>
          )}
          <div className="relative">
            <Tooltip label="Más acciones" align="end">
              <button
                className={`${iconBtn} shrink-0 aria-expanded:bg-row-hover aria-expanded:text-fg`}
                aria-label="Más acciones"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'more'}
                onClick={() => toggle('more')}
              >
                <DotsThreeVerticalIcon size={20} weight="bold" />
              </button>
            </Tooltip>
            {openMenu === 'more' && (
              <ContextMenu label="Más acciones" entries={moreEntries} onClose={closeMenu} />
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col overflow-y-auto px-3 pb-6">
        <input
          key={`title-${note.id}`}
          ref={titleRef}
          defaultValue={note.title}
          aria-label="Título"
          placeholder="Sin título"
          onChange={(e) => onChange({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            textRef.current?.focus()
          }}
          // The padding is room to click: right above, the toolbar drags the window
          className="w-full shrink-0 bg-transparent py-2 text-xl text-fg outline-none"
        />
        <div className="mb-3 flex items-center gap-2.5 text-xs text-faint">
          <div className="relative flex min-w-0">
            <button
              title="Cambiar notebook"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'notebook'}
              onClick={() => toggle('notebook')}
              className="flex min-w-0 items-center gap-1 font-bold text-fg hover:text-accent-300 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <BookIcon size={14} weight="bold" className="shrink-0" />
              <span className="truncate">{note.notebook}</span>
              <CaretDownIcon size={12} weight="bold" className="shrink-0" />
            </button>
            {openMenu === 'notebook' && (
              <Menu
                items={notebooks}
                selectedId={note.notebookId}
                onClose={closeMenu}
                onPick={(id) => {
                  setMenu(null)
                  if (id !== note.notebookId) onMove(id)
                }}
              />
            )}
          </div>

          <div className="relative flex min-w-0">
            <button
              type="button"
              aria-label={`Estado: ${statusLabels[note.status]}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'status'}
              onClick={() => toggle('status')}
              className="flex items-center gap-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
            >
              <StatusIcon status={note.status} size={14} />
              <span className={note.status === 'none' ? '' : 'text-fg'}>
                {note.status === 'none' ? 'Estado' : statusLabels[note.status]}
              </span>
              <CaretDownIcon size={10} className="shrink-0" />
            </button>
            {openMenu === 'status' && (
              <Menu
                items={noteStatuses.map((status) => ({ id: status, name: statusLabels[status] }))}
                selectedId={note.status}
                onClose={closeMenu}
                onPick={(id) => {
                  setMenu(null)
                  if (id !== note.status) onSetStatus(id as NoteStatus)
                }}
              />
            )}
          </div>

          {note.tags.map((tag) => (
            <span
              key={tag.id}
              className="flex h-chip items-center gap-1 rounded-full bg-row-selected pr-1.5 pl-2 text-2xs text-accent-300"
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
                onClose={closeMenu}
                onPick={(id) => {
                  setMenu(null)
                  onAddTag(id)
                }}
              />
            )}
          </div>
          <span>Editado {formatDate(note.updatedAt)}</span>
        </div>
        <div
          className={`min-h-0 flex-1 ${view === 'split' ? 'grid grid-cols-2 gap-6' : 'flex flex-col'}`}
        >
          {view !== 'preview' && (
            <MarkdownEditor
              key={`body-${note.id}`}
              ref={textRef}
              title={note.title}
              defaultValue={note.body}
              onChange={(body, marks) => onChange({ body }, marks)}
              requests={{
                enabled: note.deletedAt === null,
                items: pendingRequests,
                onCreate: (line, original, prompt) =>
                  onCreateRequest(note.id, line, original, prompt),
                onWrite: (line, idea) => onWriteText(note.id, line, idea),
                onUpdate: onUpdateRequest,
                onRemove: onRemoveRequest,
                onAccept: onAcceptRequest,
                onDiscard: onDiscardRequest
              }}
            />
          )}
          {view !== 'editor' && (
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-wrap gap-x-8 gap-y-2 rounded-xl bg-surface px-4 py-2.5">
                <InfoItem icon={ClockIcon} label="Creada" value={fullDate(note.createdAt)} />
                <InfoItem icon={NotePencilIcon} label="Editada" value={fullDate(note.updatedAt)} />
              </div>
              <Preview
                body={note.body}
                isLocked={lockedLines(note.body, pendingRequests)}
                onToggleTask={toggleTask}
              />
            </div>
          )}
        </div>
      </div>
      {withBars && working > 0 && (
        <WorkingBar
          working={working}
          summarizing={summarizing}
          stoppable={countWorking(requests)}
          onStopAll={onStopAll}
        />
      )}
      {summary && <DraftsBar {...summary} onViewDrafts={onViewDrafts} onSendAll={onSendAll} />}
    </div>
  )
}
