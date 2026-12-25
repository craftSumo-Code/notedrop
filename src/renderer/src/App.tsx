import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { ViewMode } from './components/Editor'
import AgentsPanel from './components/agents/AgentsPanel'
import AgentsSidebar from './components/agents/AgentsSidebar'
import RobotButton from './components/agents/RobotButton'
import {
  agentViewFromKey,
  agentViewKey,
  countRequests,
  defaultAgentView,
  draftsByNote,
  isSummarizing,
  noteBadges
} from './lib/agentViews'
import type { MarkPlace, MarkReport } from './lib/requestMarks'
import { countNotes } from './lib/counts'
import { searchNotes } from './lib/search'
import { nextSort, parseSort, sortNotes } from './lib/sort'
import { back, forward, push, startHistory } from './lib/history'
import { createSaveQueue } from './lib/saveQueue'
import type { History } from './lib/history'
import type { Sort, SortField } from './lib/sort'
import { subtreeIds, withSubtreeCounts } from './lib/notebooks'
import type {
  Agent,
  AgentRequest,
  Note,
  NoteChanges,
  NoteStatus,
  Notebook,
  Tag
} from '../../shared/types'
import { statusFromKey, statusLabels } from './lib/status'

const SAVE_DELAY = 500
const SIDEBAR_DEFAULT = 280
const SIDEBAR_MIN = 200
const SIDEBAR_MAX = 400
const SIDEBAR_KEY = 'sidebarWidth'
const SIDEBAR_VISIBLE_KEY = 'sidebarVisible'

/** What is waiting to be saved of a note: its text and where its drafts ended up. */
type Pending = {
  id: string
  changes: NoteChanges
  moves: Map<string, MarkPlace>
  removals: Set<string>
}

function clampWidth(width: number): number {
  return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(width)))
}

function savedWidth(): number {
  try {
    const value = Number(localStorage.getItem(SIDEBAR_KEY))
    return value ? clampWidth(value) : SIDEBAR_DEFAULT
  } catch {
    return SIDEBAR_DEFAULT
  }
}

function savedVisible(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_VISIBLE_KEY) !== 'false'
  } catch {
    return true
  }
}

type ResizeHandleProps = {
  width: number
  onResize: (width: number) => void
}

function ResizeHandle({ width, onResize }: ResizeHandleProps): React.JSX.Element {
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = width
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)

    const move = (ev: PointerEvent): void => onResize(clampWidth(startWidth + ev.clientX - startX))
    const up = (): void => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      document.body.classList.remove('cursor-col-resize', 'select-none')
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    document.body.classList.add('cursor-col-resize', 'select-none')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'ArrowLeft') onResize(clampWidth(width - 10))
    if (e.key === 'ArrowRight') onResize(clampWidth(width + 10))
  }

  return (
    <div
      role="separator"
      aria-label="Ancho del sidebar"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onDoubleClick={() => onResize(SIDEBAR_DEFAULT)}
      className="absolute top-0 -right-0.75 z-20 h-full w-1.5 cursor-col-resize
        hover:bg-focus/40 focus-visible:bg-focus/60 focus-visible:outline-none"
    />
  )
}

function notesIn(
  notes: Note[],
  view: string,
  notebooks: Notebook[],
  notebook?: Notebook,
  tag?: Tag
): Note[] {
  if (view === 'trash') {
    return notes.filter((n) => n.deletedAt !== null)
  }

  const active = notes.filter((n) => n.deletedAt === null)
  if (view === 'favorites') {
    return active.filter((n) => n.favorite)
  }
  const status = statusFromKey(view)
  if (status) {
    return active.filter((n) => n.status === status)
  }
  if (notebook) {
    const ids = subtreeIds(notebooks, notebook.id)
    return active.filter((n) => ids.has(n.notebookId))
  }
  if (tag) {
    return active.filter((n) => n.tags.some((t) => t.id === tag.id))
  }
  return active
}

function withMoves(list: AgentRequest[], moves: Map<string, MarkPlace>): AgentRequest[] {
  return list.map((r) => ({ ...r, ...moves.get(r.id) }))
}

/** Where drafts ended up according to what is still to be saved, the newest winning. */
function unsavedMoves(saving: Pending[], waiting: Pending | null): Map<string, MarkPlace> {
  const all = waiting ? [...saving, waiting] : saving
  return new Map(all.flatMap(({ moves }) => [...moves]))
}

function withSaved(list: Note[], id: string, changes: Partial<Note>): Note[] {
  const updated = list.map((n) => (n.id === id ? { ...n, ...changes } : n))
  return updated.sort((a, b) => b.updatedAt - a.updatedAt)
}

function titleOf(view: string, notebook?: Notebook, tag?: Tag): string {
  if (view === 'favorites') {
    return 'Favoritas'
  }
  if (view === 'trash') {
    return 'Papelera'
  }
  const status = statusFromKey(view)
  if (status) {
    return statusLabels[status]
  }
  return notebook?.name ?? tag?.name ?? 'Todas las notas'
}

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [requests, setRequests] = useState<AgentRequest[]>([])
  const [viewMode, setViewMode] = useState<ViewMode>('editor')
  const [selected, setSelected] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [failed, setFailed] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(savedVisible)
  const [expanded, setExpanded] = useState(false)
  const [history, setHistory] = useState<History>(() => startHistory({ view: 'all', noteId: null }))
  const [sidebarWidth, setSidebarWidth] = useState(savedWidth)
  const [sort, setSort] = useState<Sort>(() => {
    try {
      return parseSort(localStorage.getItem('noteSort'))
    } catch {
      return parseSort(null)
    }
  })

  const changeSort = (field: SortField): void => {
    const next = nextSort(sort, field)
    setSort(next)
    try {
      localStorage.setItem('noteSort', JSON.stringify(next))
    } catch {
      // Sort just won't be remembered
    }
  }

  const resizeSidebar = (width: number): void => {
    setSidebarWidth(width)
    try {
      localStorage.setItem(SIDEBAR_KEY, String(width))
    } catch {
      // Width just won't be remembered
    }
  }
  const pending = useRef<Pending | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saves] = useState(() => createSaveQueue<Pending>())
  const selectedNotebook = notebooks.find((nb) => nb.id === selected)
  const selectedTag = tags.find((t) => t.id === selected)
  const viewNotes = notesIn(notes, selected, notebooks, selectedNotebook, selectedTag)
  const visibleNotes = sortNotes(searchNotes(viewNotes, query), sort)
  const selectedNote = visibleNotes.find((n) => n.id === selectedId)
  const agentView = agentViewFromKey(selected)
  const pendingRequests = countRequests(requests, notes)
  const drafts = draftsByNote(requests, notes)

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_VISIBLE_KEY, String(sidebarVisible))
    } catch {
      // Visibility just won't be remembered
    }
  }, [sidebarVisible])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey)) {
        return
      }
      if (e.key.toLowerCase() === 'n' && !e.shiftKey) {
        e.preventDefault()
        document.getElementById('new-note')?.click()
      }
      if (e.key === '/') {
        e.preventDefault()
        setSidebarVisible((visible) => !visible)
      }
      if (e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setExpanded((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [list, trash, books, tagList, agentList, requestList] = await Promise.all([
          window.api.notes.list(),
          window.api.trash.list(),
          window.api.notebooks.list(),
          window.api.tags.list(),
          window.api.agents.list(),
          window.api.requests.list()
        ])
        setNotes([...list, ...trash])
        setNotebooks(books)
        setTags(tagList)
        setAgents(agentList)
        setRequests(requestList)
        setSelectedId(list[0]?.id ?? null)
        setHistory(startHistory({ view: 'all', noteId: list[0]?.id ?? null }))
      } catch {
        setFailed(true)
      }
    }
    load()
  }, [])

  useEffect(
    () =>
      window.api.requests.onChanged(async () => {
        try {
          const list = await window.api.requests.list()
          setRequests(withMoves(list, unsavedMoves(saves.underWay(), pending.current)))
        } catch {
          // The list on screen stays until the next change
        }
      }),
    [saves]
  )

  const write = async (current: Pending): Promise<void> => {
    const { id, updatedAt } = await window.api.notes.update(current.id, current.changes)
    setNotes((list) => withSaved(list, id, { updatedAt }))
    await saveRequests(current)
  }

  /** Saves what is waiting; resolves once that and any save already under way are done. */
  const save = (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    const current = pending.current
    pending.current = null
    return saves.flush(current, write)
  }

  const forgetRequest = (id: string): void => {
    pending.current?.moves.delete(id)
    pending.current?.removals.delete(id)
    setRequests((list) => list.filter((r) => r.id !== id))
  }

  // A request that fails must not stop the others, nor what was waiting for the note to be saved
  const saveRequests = async ({ moves, removals }: Pending): Promise<void> => {
    for (const id of removals) {
      try {
        await window.api.requests.remove(id)
        forgetRequest(id)
      } catch {
        // It stays; the next edit of the note tries again
      }
    }
    for (const [id, place] of moves) {
      if (removals.has(id)) continue
      try {
        await window.api.requests.update(id, place)
      } catch {
        // It was removed meanwhile
      }
    }
  }

  const handleChange = (changes: Partial<NoteChanges>, marks: MarkReport[] = []): void => {
    if (!selectedNote) {
      return
    }

    if (pending.current && pending.current.id !== selectedNote.id) {
      save()
    }

    const next: NoteChanges = {
      title: selectedNote.title,
      body: selectedNote.body,
      ...pending.current?.changes,
      ...changes
    }
    const moves = new Map(pending.current?.moves)
    const removals = new Set(pending.current?.removals)
    for (const { id, removed, place } of marks) {
      if (removed) {
        removals.add(id)
      } else {
        removals.delete(id)
      }
      const known = moves.get(id) ?? requests.find((r) => r.id === id)
      const rewritten = place?.original !== undefined && known?.original !== place.original
      if (place && known && (known.line !== place.line || rewritten)) {
        moves.set(id, place)
      }
    }
    pending.current = { id: selectedNote.id, changes: next, moves, removals }
    setNotes((list) => list.map((n) => (n.id === selectedNote.id ? { ...n, ...next } : n)))
    // Shown right away: the editor can be rebuilt before the save
    if (moves.size > 0) {
      setRequests((list) => withMoves(list, moves))
    }

    if (timer.current) {
      clearTimeout(timer.current)
    }
    timer.current = setTimeout(save, SAVE_DELAY)
  }

  const handleCreate = async (): Promise<void> => {
    await save()
    const view = agentView ? 'all' : selected
    let note = await window.api.notes.create(selectedNotebook?.id)
    if (selectedTag) {
      note = await window.api.notes.tag(note.id, selectedTag.id)
    }
    if (selected === 'favorites') {
      note = await window.api.notes.favorite(note.id, true)
    }
    setNotes((list) => [note, ...list])
    setSelected(view)
    setSelectedId(note.id)
    setHistory((h) => push(h, { view, noteId: note.id }))
    setQuery('')
  }

  const handleSelect = (key: string): void => {
    setSelected(key)
    setQuery('')
    const notebook = notebooks.find((nb) => nb.id === key)
    const tag = tags.find((t) => t.id === key)
    const noteId = agentViewFromKey(key)
      ? null
      : (sortNotes(notesIn(notes, key, notebooks, notebook, tag), sort)[0]?.id ?? null)
    setSelectedId(noteId)
    setHistory((h) => push(h, { view: key, noteId }))
  }

  const handleOpenAgents = (): void => {
    if (!agentView) {
      handleSelect(agentViewKey(defaultAgentView(pendingRequests)))
    }
  }

  const handleOpenNote = (id: string): void => {
    setSelectedId(id)
    setHistory((h) => push(h, { view: selected, noteId: id }))
  }

  // Leaves the agents views for the note, in its notebook, as one step of the history
  const handleShowNote = ({ id, notebookId }: Note): void => {
    setSelected(notebookId)
    setSelectedId(id)
    setQuery('')
    setHistory((h) => push(h, { view: notebookId, noteId: id }))
  }

  const noteExists = (id: string | null): boolean => id === null || notes.some((n) => n.id === id)

  const navigate = (direction: 'back' | 'forward'): void => {
    const result = (direction === 'back' ? back : forward)(history, noteExists)
    if (!result) {
      return
    }
    setHistory(result.history)
    setSelected(result.entry.view)
    setSelectedId(result.entry.noteId)
    setQuery('')
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey) || (e.key !== '[' && e.key !== ']')) {
        return
      }
      e.preventDefault()
      document.getElementById(e.key === '[' ? 'nav-back' : 'nav-forward')?.click()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const canBack = back(history, noteExists) !== null
  const canForward = forward(history, noteExists) !== null

  const handleCreateNotebook = async (
    name: string,
    parentId?: string,
    templateId?: string,
    onNewTags?: () => void
  ): Promise<boolean> => {
    try {
      if (templateId) {
        const created = await window.api.notebooks.createFromTemplate(name, templateId, parentId)
        setNotebooks((list) => [...list, ...created.notebooks])
        const newTags = created.tags.filter((tag) => !tags.some((t) => t.id === tag.id))
        if (newTags.length > 0) {
          setTags((list) => [...list, ...newTags])
          onNewTags?.()
        }
        return true
      }
      const notebook = await window.api.notebooks.create(name, parentId)
      setNotebooks((list) => [...list, notebook])
      return true
    } catch {
      return false
    }
  }

  const handleMoveNotebook = async (id: string, parentId: string | null): Promise<boolean> => {
    try {
      const moved = await window.api.notebooks.move(id, parentId)
      setNotebooks((list) => list.map((nb) => (nb.id === id ? moved : nb)))
      return true
    } catch {
      return false
    }
  }

  const handleCreateTag = async (name: string): Promise<boolean> => {
    try {
      const tag = await window.api.tags.create(name)
      setTags((list) => [...list, tag])
      return true
    } catch {
      return false
    }
  }

  const handleMove = async (notebookId: string): Promise<void> => {
    if (!selectedNote || selectedNote.notebookId === notebookId) {
      return
    }

    try {
      const moved = await window.api.notes.move(selectedNote.id, notebookId)
      const { notebook, updatedAt } = moved
      setNotes((list) => withSaved(list, moved.id, { notebookId, notebook, updatedAt }))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const applyTags = ({ id, tags: noteTags, updatedAt }: Note): void => {
    setNotes((list) => withSaved(list, id, { tags: noteTags, updatedAt }))
  }

  const handleAddTag = async (tagId: string): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyTags(await window.api.notes.tag(selectedNote.id, tagId))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleRemoveTag = async (tagId: string): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyTags(await window.api.notes.untag(selectedNote.id, tagId))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleCreateRequest = async (
    noteId: string,
    line: number,
    original: string,
    prompt: string
  ): Promise<void> => {
    await save()
    const created = await window.api.requests.create(noteId, line, original, prompt)
    try {
      const list = await window.api.requests.list()
      setRequests(withMoves(list, unsavedMoves(saves.underWay(), pending.current)))
    } catch {
      // It was saved: failing to reload must not be reported as a failure to save
      setRequests((list) => [...list, created])
    }
  }

  const handleUpdateRequest = async (id: string, prompt: string): Promise<void> => {
    const updated = await window.api.requests.update(id, prompt)
    setRequests((list) =>
      list.map((r) => (r.id === id ? { ...updated, line: r.line, original: r.original } : r))
    )
  }

  const handleRemoveRequest = async (id: string): Promise<void> => {
    await window.api.requests.remove(id)
    forgetRequest(id)
  }

  /** Sends every draft, after saving what was written; false when nothing could be sent. */
  const handleSendAll = async (): Promise<boolean> => {
    try {
      await save()
      const sent = new Map((await window.api.requests.sendAll()).map((r) => [r.id, r]))
      setRequests((list) => list.map((r) => sent.get(r.id) ?? r))
      return true
    } catch {
      // The drafts stay as they were
      return false
    }
  }

  const handleSendFromList = async (): Promise<void> => {
    if (await handleSendAll()) {
      handleSelect(agentViewKey('working'))
    }
  }

  const handleStopAll = async (): Promise<void> => {
    const stopped = new Map((await window.api.requests.stopAll()).map((r) => [r.id, r]))
    // Where each paragraph is on screen may not be saved yet
    setRequests((list) =>
      list.map((r) => {
        const draft = stopped.get(r.id)
        return draft ? { ...draft, line: r.line, original: r.original } : r
      })
    )
  }

  const handleStopFromList = async (): Promise<void> => {
    await handleStopAll()
    handleSelect(agentViewKey('drafts'))
  }

  const handleDuplicate = async (): Promise<void> => {
    if (!selectedNote) {
      return
    }
    await save()
    const source = selectedNote
    try {
      let copy = await window.api.notes.create(source.notebookId)
      copy = await window.api.notes.update(copy.id, {
        title: `${source.title || 'Sin título'} (copia)`,
        body: source.body
      })
      for (const tag of source.tags) {
        copy = await window.api.notes.tag(copy.id, tag.id)
      }
      if (source.status !== 'none') {
        copy = await window.api.notes.status(copy.id, source.status)
      }
      setNotes((list) => [copy, ...list])
      setSelectedId(copy.id)
      setHistory((h) => push(h, { view: selected, noteId: copy.id }))
    } catch {
      // Si falla, la lista queda como estaba.
    }
  }

  const applyFlags = ({ id, favorite, status, deletedAt, updatedAt }: Note): void => {
    setNotes((list) => withSaved(list, id, { favorite, status, deletedAt, updatedAt }))
  }

  const handleSetStatus = async (status: NoteStatus): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyFlags(await window.api.notes.status(selectedNote.id, status))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleToggleFavorite = async (): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyFlags(await window.api.notes.favorite(selectedNote.id, !selectedNote.favorite))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleTrash = async (): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyFlags(await window.api.notes.trash(selectedNote.id))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleRestore = async (): Promise<void> => {
    if (!selectedNote) {
      return
    }

    try {
      applyFlags(await window.api.notes.restore(selectedNote.id))
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  const handleEmptyTrash = async (): Promise<void> => {
    try {
      await save()
      await window.api.trash.empty()
      setNotes((list) => list.filter((n) => n.deletedAt === null))
    } catch {
      // Si falla, la papelera queda como estaba en pantalla.
    }
  }

  const navigation = {
    canBack,
    canForward,
    onBack: () => navigate('back'),
    onForward: () => navigate('forward')
  }

  return (
    <div className="flex h-full">
      {sidebarVisible && !expanded && (
        <aside
          style={{ width: sidebarWidth }}
          className="relative flex shrink-0 flex-col border-r border-border bg-surface"
        >
          <ResizeHandle width={sidebarWidth} onResize={resizeSidebar} />
          <div className="drag h-list-header shrink-0" />
          <div className="scroll-thin mr-1 min-h-0 flex-1 overflow-y-auto pb-3">
            <Sidebar
              notebooks={notebooks}
              tags={tags}
              counts={withSubtreeCounts(countNotes(notes), notebooks)}
              selected={selected}
              onSelect={handleSelect}
              onCreateNotebook={handleCreateNotebook}
              onMoveNotebook={handleMoveNotebook}
              onCreateTag={handleCreateTag}
              agentsButton={
                <RobotButton
                  pending={pendingRequests}
                  open={agentView !== undefined}
                  onClick={handleOpenAgents}
                />
              }
            />
          </div>
        </aside>
      )}

      {!expanded && agentView && sidebarVisible && (
        <AgentsSidebar
          selected={agentView}
          pending={pendingRequests}
          agentCount={agents.length}
          onSelect={(view) => handleSelect(agentViewKey(view))}
        />
      )}

      {!expanded && !agentView && (
        <section className="w-75 shrink-0 border-r border-border">
          <NoteList
            title={titleOf(selected, selectedNotebook, selectedTag)}
            notes={visibleNotes}
            badges={noteBadges(requests, notes)}
            selectedId={selectedId}
            query={query}
            onSearch={setQuery}
            onSelect={handleOpenNote}
            onCreate={handleCreate}
            sort={sort}
            onSort={changeSort}
            sidebarVisible={sidebarVisible}
            onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
            onEmptyTrash={selected === 'trash' ? handleEmptyTrash : undefined}
          />
        </section>
      )}

      <main className="min-w-0 flex-1 overflow-hidden">
        {failed ? (
          <div className="flex h-full items-center justify-center text-faint">
            No se pudieron cargar las notas
          </div>
        ) : agentView ? (
          <AgentsPanel
            view={agentView}
            expanded={expanded}
            onToggleExpand={() => setExpanded((value) => !value)}
            sidebarVisible={sidebarVisible}
            onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
            onNewNote={handleCreate}
            requests={requests}
            notes={notes}
            notebooks={notebooks}
            onOpenNote={handleShowNote}
            onUpdateRequest={handleUpdateRequest}
            onRemoveRequest={handleRemoveRequest}
            onSendAll={handleSendFromList}
            onStopAll={handleStopFromList}
            {...navigation}
          />
        ) : (
          <Editor
            note={selectedNote}
            view={viewMode}
            onViewChange={setViewMode}
            notebooks={notebooks}
            tags={tags}
            requests={requests}
            drafts={drafts}
            working={pendingRequests.working}
            summarizing={isSummarizing(requests, notes)}
            onCreateRequest={handleCreateRequest}
            onUpdateRequest={handleUpdateRequest}
            onRemoveRequest={handleRemoveRequest}
            onViewDrafts={() => handleSelect(agentViewKey('drafts'))}
            onSendAll={handleSendAll}
            onStopAll={handleStopAll}
            onChange={handleChange}
            onMove={handleMove}
            onAddTag={handleAddTag}
            onRemoveTag={handleRemoveTag}
            onToggleFavorite={handleToggleFavorite}
            onTrash={handleTrash}
            onRestore={handleRestore}
            onDuplicate={handleDuplicate}
            onSetStatus={handleSetStatus}
            expanded={expanded}
            onToggleExpand={() => setExpanded((value) => !value)}
            {...navigation}
          />
        )}
      </main>
    </div>
  )
}

export default App
