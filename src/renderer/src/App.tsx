import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import SidebarFooter from './components/SidebarFooter'
import UpdateNotice from './components/UpdateNotice'
import SettingsDialog from './components/settings/SettingsDialog'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { ViewMode } from './components/Editor'
import type { MarkdownEditorHandle } from './components/MarkdownEditor'
import Board from './components/Board'
import TemplatesPanel from './components/TemplatesPanel'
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
import { WRITE_PROMPT } from '../../shared/writer'
import { loadBoards, saveBoards } from './lib/board'
import { countNotes } from './lib/counts'
import { createPendingSaves } from './lib/pendingSaves'
import { searchNotes } from './lib/search'
import { loadSidebarSections, saveSidebarSections } from './lib/sidebarSections'
import { nextSort, parseSort, sortNotes } from './lib/sort'
import { back, forward, push, replaceCurrent, replaceView, startHistory } from './lib/history'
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
  SaveKeyResult,
  Settings,
  Tag,
  Theme,
  Update
} from '../../shared/types'
import { findTemplate } from '../../shared/notebookTemplates'
import { applyProposal } from '../../shared/blocks'
import type { ModelId } from '../../shared/models'
import { statusFromKey, statusLabels } from './lib/status'
import { TEMPLATES_VIEW } from './lib/templates'

const SAVE_DELAY = 500
const SIDEBAR_DEFAULT = 280
const SIDEBAR_MIN = 200
const SIDEBAR_MAX = 400
const SIDEBAR_KEY = 'sidebarWidth'
const SIDEBAR_VISIBLE_KEY = 'sidebarVisible'

/** What is waiting to be saved of a note: its text and where its drafts ended up. */
type Pending = {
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

/** Where drafts ended up according to what is still to be saved. */
function unsavedMoves(unsaved: Pending[]): Map<string, MarkPlace> {
  return new Map(unsaved.flatMap(({ moves }) => [...moves]))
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
  const [settings, setSettings] = useState<Settings>({
    theme: 'system',
    userName: '',
    apiKey: 'none',
    models: {},
    version: ''
  })
  const [update, setUpdate] = useState<Update | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('editor')
  const [selected, setSelected] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  // Editing a note must not take it out of the search it was found with
  const [editedInSearch, setEditedInSearch] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(savedVisible)
  const [expanded, setExpanded] = useState(false)
  const [sidebarSections, setSidebarSections] = useState(loadSidebarSections)
  const [boards, setBoards] = useState(loadBoards)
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
  const [pending] = useState(() => createPendingSaves<Pending>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const textRef = useRef<MarkdownEditorHandle>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const createdNoteId = useRef<string | null>(null)
  const shownNoteId = useRef<string | undefined>(undefined)
  const selectedNotebook = notebooks.find((nb) => nb.id === selected)
  const selectedTag = tags.find((t) => t.id === selected)
  const viewNotes = notesIn(notes, selected, notebooks, selectedNotebook, selectedTag)
  const visibleNotes = sortNotes(searchNotes(viewNotes, query, editedInSearch), sort)
  const selectedNote = visibleNotes.find((n) => n.id === selectedId)
  // A note opened from the board takes its place, next to the list
  const boardNotebook =
    selectedId === null && selectedNotebook && boards.includes(selectedNotebook.id)
      ? selectedNotebook
      : undefined
  const agentView = agentViewFromKey(selected)
  const templatesOpen = selected === TEMPLATES_VIEW
  const pendingRequests = countRequests(requests, notes)
  const drafts = draftsByNote(requests, notes)

  // Layout effects: saved before the change is painted, so closing the app right away keeps it
  useLayoutEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_VISIBLE_KEY, String(sidebarVisible))
    } catch {
      // Visibility just won't be remembered
    }
  }, [sidebarVisible])

  useLayoutEffect(() => {
    shownNoteId.current = selectedNote?.id
    // A new note starts by its title, ready to type
    if (createdNoteId.current !== null && createdNoteId.current === selectedNote?.id) {
      createdNoteId.current = null
      titleRef.current?.focus()
    }
  })

  useLayoutEffect(() => {
    saveSidebarSections(sidebarSections)
  }, [sidebarSections])

  useLayoutEffect(() => {
    saveBoards(boards)
  }, [boards])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      // Menus that use Escape to close call preventDefault before it gets here
      if (e.key === 'Escape') {
        if (!e.defaultPrevented && !e.isComposing && !e.repeat) {
          setExpanded(false)
        }
        return
      }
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

  useEffect(() => {
    window.api.settings
      .get()
      .then(setSettings)
      .catch(() => {
        // The notes work without them
      })
  }, [])

  useEffect(() => {
    window.api.updates
      .get()
      .then((found) => setUpdate((current) => current ?? found))
      .catch(() => {
        // The notice shows up the next time the app opens
      })
    return window.api.updates.onChanged(setUpdate)
  }, [])

  useEffect(
    () =>
      window.api.requests.onChanged(async () => {
        try {
          const list = await window.api.requests.list()
          setRequests(withMoves(list, unsavedMoves(pending.values())))
        } catch {
          // The list on screen stays until the next change
        }
      }),
    [pending]
  )

  useEffect(() => {
    // Closing the window, quitting and reloading all go through here
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      const saveNow = (id: string, { changes, moves, removals }: Pending): boolean =>
        window.api.notes.updateSync(id, changes, { moves: [...moves], removals: [...removals] })
      if (!pending.flushSync(saveNow)) {
        e.preventDefault()
        setSaveFailed(true)
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [pending])

  const write = async (id: string, current: Pending): Promise<void> => {
    const { updatedAt } = await window.api.notes.update(id, current.changes)
    setNotes((list) => withSaved(list, id, { updatedAt }))
    await saveRequests(current)
  }

  /**
   * Saves what is waiting, after any save already under way. Returns whether everything was saved;
   * what wasn't stays pending.
   */
  const save = async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }

    const saved = await pending.flush(write)
    setSaveFailed(!saved)
    return saved
  }

  const forgetRequest = (id: string): void => {
    for (const { moves, removals } of pending.values()) {
      moves.delete(id)
      removals.delete(id)
    }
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

    const next: NoteChanges = {
      title: selectedNote.title,
      body: selectedNote.body,
      ...pending.get(selectedNote.id)?.changes,
      ...changes
    }
    const unsaved = pending.get(selectedNote.id)
    const moves = new Map(unsaved?.moves)
    const removals = new Set(unsaved?.removals)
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
    pending.set(selectedNote.id, { changes: next, moves, removals })
    setEditedInSearch(selectedNote.id)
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
    const view = agentView || templatesOpen ? 'all' : selected
    let note = await window.api.notes.create(selectedNotebook?.id)
    if (selectedTag) {
      note = await window.api.notes.tag(note.id, selectedTag.id)
    }
    if (selected === 'favorites') {
      note = await window.api.notes.favorite(note.id, true)
    }
    const status = statusFromKey(selected)
    if (status) {
      note = await window.api.notes.status(note.id, status)
    }
    createdNoteId.current = note.id
    setNotes((list) => [note, ...list])
    setSelected(view)
    setSelectedId(note.id)
    setHistory((h) => push(h, { view, noteId: note.id }))
    setQuery('')
  }

  /** The note a view opens with; none for a board and for the views without a note list. */
  const firstNoteOf = (key: string, list = notes, books = notebooks): string | null => {
    if (agentViewFromKey(key) || key === TEMPLATES_VIEW || boards.includes(key)) {
      return null
    }
    const notebook = books.find((nb) => nb.id === key)
    const tag = tags.find((t) => t.id === key)
    return sortNotes(notesIn(list, key, books, notebook, tag), sort)[0]?.id ?? null
  }

  const handleSelect = (key: string): void => {
    const noteId = firstNoteOf(key)
    setSelected(key)
    setQuery('')
    setSelectedId(noteId)
    setHistory((h) => push(h, { view: key, noteId }))
  }

  const handleOpenAgents = (): void => {
    if (!agentView) {
      handleSelect(agentViewKey(defaultAgentView(pendingRequests)))
    }
  }

  const handleSearch = (text: string): void => {
    setQuery(text)
    setEditedInSearch(null)
  }

  const handleOpenNote = (id: string): void => {
    if (id !== selectedId) setEditedInSearch(null)
    setSelectedId(id)
    setHistory((h) => push(h, { view: selected, noteId: id }))
  }

  const handleShowBoard = (): void => {
    if (!selectedNotebook) return
    const { id } = selectedNotebook
    setBoards((ids) => (ids.includes(id) ? ids : [...ids, id]))
    setSelectedId(null)
    setQuery('')
    setHistory((h) => push(h, { view: id, noteId: null }))
  }

  const handleShowList = (): void => {
    const noteId = sortNotes(viewNotes, sort)[0]?.id ?? null
    setBoards((ids) => ids.filter((id) => id !== selected))
    setSelectedId(noteId)
    setHistory((h) => replaceCurrent(h, { view: selected, noteId }))
  }

  // Leaves the agents views for the note, in its notebook, as one step of the history
  const handleShowNote = ({ id, notebookId }: Note): void => {
    setSelected(notebookId)
    setSelectedId(id)
    setQuery('')
    setHistory((h) => push(h, { view: notebookId, noteId: id }))
  }

  const handleCreateNoteFromTemplate = async (templateId: string): Promise<boolean> => {
    await save()
    try {
      const note = await window.api.notes.createFromTemplate(templateId)
      setNotes((list) => [note, ...list])
      handleShowNote(note)
      return true
    } catch {
      return false
    }
  }

  const noteExists = (id: string | null): boolean => id === null || notes.some((n) => n.id === id)

  const navigate = (direction: 'back' | 'forward'): void => {
    const result = (direction === 'back' ? back : forward)(history, noteExists)
    if (!result) {
      return
    }
    setHistory(result.history)
    setSelected(result.entry.view)
    // What was a board may be a list by now, which always has a note open
    setSelectedId(result.entry.noteId ?? firstNoteOf(result.entry.view))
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
  ): Promise<{ notebook: Notebook; examples: Note[] } | null> => {
    try {
      if (templateId) {
        const created = await window.api.notebooks.createFromTemplate(name, templateId, parentId)
        setNotebooks((list) => [...list, ...created.notebooks])
        setNotes((list) => [...created.notes, ...list])
        const newTags = created.tags.filter((tag) => !tags.some((t) => t.id === tag.id))
        if (newTags.length > 0) {
          setTags((list) => [...list, ...newTags])
          onNewTags?.()
        }
        const notebook = created.notebooks[0]
        if (findTemplate(templateId)?.board) {
          setBoards((ids) => [...ids, notebook.id])
          return { notebook, examples: [] }
        }
        return { notebook, examples: created.notes }
      }
      const notebook = await window.api.notebooks.create(name, parentId)
      setNotebooks((list) => [...list, notebook])
      return { notebook, examples: [] }
    } catch {
      return null
    }
  }

  // From the templates view, the new notebook opens in the sidebar with what it brings
  const handleCreateNotebookFromTemplates = async (
    name: string,
    templateId?: string
  ): Promise<boolean> => {
    const created = await handleCreateNotebook(name, undefined, templateId, () =>
      setSidebarSections((state) => ({ ...state, tags: true }))
    )
    if (!created) {
      return false
    }

    const { notebook, examples } = created
    const noteId = sortNotes(examples, sort)[0]?.id ?? null
    setSidebarSections((state) => ({
      ...state,
      notebooks: true,
      expanded: [...state.expanded, notebook.id]
    }))
    setSelected(notebook.id)
    setSelectedId(noteId)
    setQuery('')
    setHistory((h) => push(h, { view: notebook.id, noteId }))
    return true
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

  // The view of something deleted goes to `to`; the open note stays open
  const leaveView = (id: string, to: string): void => {
    setSelected((view) => (view === id ? to : view))
    setHistory((h) => replaceView(h, id, to))
  }

  const handleRenameNotebook = async (id: string, name: string): Promise<boolean> => {
    try {
      const renamed = await window.api.notebooks.rename(id, name)
      setNotebooks((list) => list.map((nb) => (nb.id === id ? renamed : nb)))
      setNotes((list) =>
        list.map((n) => (n.notebookId === id ? { ...n, notebook: renamed.name } : n))
      )
      return true
    } catch {
      return false
    }
  }

  const handleDeleteNotebook = async (id: string, notesTo?: string): Promise<boolean> => {
    try {
      const parentId = notebooks.find((nb) => nb.id === id)?.parentId
      const result = await window.api.notebooks.delete(id, notesTo)
      const target = result.notesTo
      const withTarget = (list: Note[]): Note[] =>
        target
          ? list.map((n) =>
              n.notebookId === id ? { ...n, notebookId: target.id, notebook: target.name } : n
            )
          : list
      const to = parentId ?? 'all'
      setNotebooks(result.notebooks)
      setNotes(withTarget)
      leaveView(id, to)
      // A board had no note open, and the list it goes to needs one
      if (selected === id && selectedId === null) {
        setSelectedId(firstNoteOf(to, withTarget(notes), result.notebooks))
      }
      setBoards((ids) => ids.filter((other) => other !== id))
      return true
    } catch {
      return false
    }
  }

  const handleRenameTag = async (id: string, name: string): Promise<boolean> => {
    try {
      const renamed = await window.api.tags.rename(id, name)
      const rename = (list: Tag[]): Tag[] => list.map((t) => (t.id === id ? renamed : t))
      setTags(rename)
      setNotes((list) => list.map((n) => ({ ...n, tags: rename(n.tags) })))
      return true
    } catch {
      return false
    }
  }

  const handleDeleteTag = async (id: string): Promise<boolean> => {
    try {
      await window.api.tags.delete(id)
      const without = (list: Tag[]): Tag[] => list.filter((t) => t.id !== id)
      setTags(without)
      setNotes((list) => list.map((n) => ({ ...n, tags: without(n.tags) })))
      leaveView(id, 'all')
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

  /** Returns whether they could be loaded. */
  const reloadRequests = async (): Promise<boolean> => {
    try {
      const list = await window.api.requests.list()
      setRequests(withMoves(list, unsavedMoves(pending.values())))
      return true
    } catch {
      return false
    }
  }

  const handleCreateRequest = async (
    noteId: string,
    line: number,
    original: string,
    prompt: string
  ): Promise<AgentRequest> => {
    if (!(await save())) throw new Error('No se pudo guardar la nota')
    const created = await window.api.requests.create(noteId, line, original, prompt)
    // It was saved: failing to reload must not be reported as a failure to save
    if (!(await reloadRequests())) setRequests((list) => [...list, created])
    return created
  }

  const showSent = (requests: AgentRequest[]): void => {
    const sent = new Map(requests.map((r) => [r.id, r]))
    setRequests((list) => list.map((r) => sent.get(r.id) ?? r))
  }

  const handleWriteText = async (noteId: string, line: number, idea: string): Promise<void> => {
    const { id } = await handleCreateRequest(noteId, line, idea, WRITE_PROMPT)
    try {
      showSent(await window.api.requests.send(id))
    } catch {
      // It stays as a draft, to be sent from there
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

  const handleAcceptRequest = async (id: string): Promise<void> => {
    // The proposal goes into the text of the database, which has to be the one on screen
    if (!(await save())) throw new Error('No se pudo guardar la nota')
    const { note, request } = await window.api.requests.accept(id)
    const { line, original, result } = request
    const apply = (text: string): string =>
      applyProposal(text, { line, original, result: result ?? '' })?.text ?? text

    // Something typed meanwhile is still to be saved, and must not take the proposal out
    const unsaved = pending.get(note.id)
    const body = unsaved ? apply(unsaved.changes.body) : note.body
    if (unsaved) pending.set(note.id, { ...unsaved, changes: { ...unsaved.changes, body } })
    setNotes((list) => withSaved(list, note.id, { body, updatedAt: note.updatedAt }))
    if (shownNoteId.current === note.id) {
      setEditedInSearch(note.id)
      textRef.current?.replaceText(apply)
    }
    // The lines of the others moved with the text
    if (!(await reloadRequests())) {
      setRequests((list) => list.map((r) => (r.id === id ? request : r)))
    }
  }

  const handleDiscardRequest = async (id: string): Promise<void> => {
    const discarded = await window.api.requests.discard(id)
    setRequests((list) => list.map((r) => (r.id === id ? discarded : r)))
  }

  /** Sends every draft, after saving what was written; false when nothing could be sent. */
  const handleSendAll = async (): Promise<boolean> => {
    try {
      if (!(await save())) return false
      showSent(await window.api.requests.sendAll())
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
      setQuery('')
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

  const handleMoveCard = async (id: string, status: NoteStatus): Promise<boolean> => {
    try {
      applyFlags(await window.api.notes.status(id, status))
      return true
    } catch {
      return false
    }
  }

  const handleAddCard = async (title: string, status: NoteStatus): Promise<boolean> => {
    let added = false
    let note: Note | undefined
    try {
      note = await window.api.notes.create(selectedNotebook?.id)
      note = await window.api.notes.update(note.id, { title, body: '' })
      // From here on it is on the board, even if in another column: trying again would repeat it
      added = true
      note = await window.api.notes.status(note.id, status)
    } catch {
      // What was created is shown as it is
    }
    const created = note
    if (created) setNotes((list) => [created, ...list])
    return added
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
      pending.drop(notes.filter((n) => n.deletedAt !== null).map((n) => n.id))
      setNotes((list) => list.filter((n) => n.deletedAt === null))
    } catch {
      // Si falla, la papelera queda como estaba en pantalla.
    }
  }

  const handleChangeTheme = async (theme: Theme): Promise<boolean> => {
    const previous = settings.theme
    setSettings((current) => ({ ...current, theme }))
    try {
      await window.api.settings.setTheme(theme)
      return true
    } catch {
      setSettings((current) => ({ ...current, theme: previous }))
      return false
    }
  }

  const handleSaveApiKey = async (key: string): Promise<SaveKeyResult> => {
    const result = await window.api.settings.saveApiKey(key)
    if (result.ok) {
      setSettings((current) => ({ ...current, apiKey: result.apiKey }))
    }
    return result
  }

  const handleRemoveApiKey = async (): Promise<void> => {
    await window.api.settings.removeApiKey()
    setSettings((current) => ({ ...current, apiKey: 'none' }))
  }

  const handleChangeModel = async (agentIds: string[], model: ModelId): Promise<void> => {
    const models = await window.api.settings.setModel(agentIds, model)
    setSettings((current) => ({ ...current, models }))
  }

  const handleApplyUpdate = async (): Promise<void> => {
    // Installing closes the app: what couldn't be saved would be lost
    if (await save()) await window.api.updates.apply()
  }

  const navigation = {
    canBack,
    canForward,
    onBack: () => navigate('back'),
    onForward: () => navigate('forward')
  }

  const panel = {
    expanded,
    onToggleExpand: () => setExpanded((value) => !value),
    sidebarVisible,
    onToggleSidebar: () => setSidebarVisible((visible) => !visible),
    onNewNote: handleCreate,
    ...navigation
  }

  return (
    <div className="flex h-full">
      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          agents={agents}
          onChangeTheme={handleChangeTheme}
          onSaveKey={handleSaveApiKey}
          onRemoveKey={handleRemoveApiKey}
          onChangeModel={handleChangeModel}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {sidebarVisible && !expanded && (
        <aside
          style={{ width: sidebarWidth }}
          className="relative flex shrink-0 flex-col border-r border-border bg-surface"
        >
          <ResizeHandle width={sidebarWidth} onResize={resizeSidebar} />
          <div className="drag h-list-header shrink-0" />
          <div className="scroll-thin mr-1 min-h-0 flex-1 overflow-y-auto pb-3">
            <Sidebar
              notes={notes}
              notebooks={notebooks}
              tags={tags}
              counts={withSubtreeCounts(countNotes(notes), notebooks)}
              selected={selected}
              openState={sidebarSections}
              onOpenStateChange={setSidebarSections}
              onSelect={handleSelect}
              onCreateNotebook={handleCreateNotebook}
              onMoveNotebook={handleMoveNotebook}
              onRenameNotebook={handleRenameNotebook}
              onDeleteNotebook={handleDeleteNotebook}
              onCreateTag={handleCreateTag}
              onRenameTag={handleRenameTag}
              onDeleteTag={handleDeleteTag}
              agentsButton={
                <RobotButton
                  pending={pendingRequests}
                  open={agentView !== undefined}
                  onClick={handleOpenAgents}
                />
              }
            />
          </div>
          {update && (
            <UpdateNotice
              update={update}
              onApply={handleApplyUpdate}
              onDismiss={() => setUpdate(null)}
            />
          )}
          <SidebarFooter
            userName={settings.userName}
            onOpenSettings={() => setSettingsOpen(true)}
          />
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

      {!expanded && !agentView && !templatesOpen && !boardNotebook && (
        <section className="w-75 shrink-0 border-r border-border">
          <NoteList
            title={titleOf(selected, selectedNotebook, selectedTag)}
            notes={visibleNotes}
            badges={noteBadges(requests, notes)}
            notebooks={notebooks}
            selectedId={selectedId}
            query={query}
            onSearch={handleSearch}
            onSelect={handleOpenNote}
            onCreate={handleCreate}
            sort={sort}
            onSort={changeSort}
            sidebarVisible={sidebarVisible}
            onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
            onEmptyTrash={selected === 'trash' ? handleEmptyTrash : undefined}
            onShowBoard={selectedNotebook && handleShowBoard}
          />
        </section>
      )}

      <main className="relative min-w-0 flex-1 overflow-hidden">
        {failed ? (
          <div className="flex h-full items-center justify-center text-faint">
            No se pudieron cargar las notas
          </div>
        ) : agentView ? (
          <AgentsPanel
            view={agentView}
            requests={requests}
            notes={notes}
            notebooks={notebooks}
            onOpenNote={handleShowNote}
            onUpdateRequest={handleUpdateRequest}
            onRemoveRequest={handleRemoveRequest}
            onAcceptRequest={handleAcceptRequest}
            onDiscardRequest={handleDiscardRequest}
            onSendAll={handleSendFromList}
            onStopAll={handleStopFromList}
            {...panel}
          />
        ) : templatesOpen ? (
          <TemplatesPanel
            onCreateNote={handleCreateNoteFromTemplate}
            onCreateNotebook={handleCreateNotebookFromTemplates}
            {...panel}
          />
        ) : boardNotebook ? (
          <Board
            key={boardNotebook.id}
            notebook={boardNotebook}
            notes={viewNotes}
            onOpenNote={handleOpenNote}
            onMoveCard={handleMoveCard}
            onAddCard={handleAddCard}
            onShowList={handleShowList}
            {...panel}
          />
        ) : (
          <Editor
            titleRef={titleRef}
            textRef={textRef}
            note={selectedNote}
            // The Inbox always exists: without notebooks, nothing has loaded yet
            noNotes={notebooks.length > 0 && notes.length === 0}
            view={viewMode}
            onViewChange={setViewMode}
            notebooks={notebooks}
            tags={tags}
            requests={requests}
            drafts={drafts}
            working={pendingRequests.working}
            summarizing={isSummarizing(requests, notes)}
            onCreateRequest={async (...request) => {
              await handleCreateRequest(...request)
            }}
            onWriteText={handleWriteText}
            onUpdateRequest={handleUpdateRequest}
            onRemoveRequest={handleRemoveRequest}
            onAcceptRequest={handleAcceptRequest}
            onDiscardRequest={handleDiscardRequest}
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
        {saveFailed && (
          <div
            role="alert"
            className="absolute inset-x-3 bottom-3 z-20 flex items-center gap-3 rounded-lg border border-red bg-surface px-3 py-2 text-13 text-fg shadow-lg"
          >
            <span className="flex-1">
              No se pudieron guardar los últimos cambios. Siguen en pantalla, pero se perderán si
              cerrás la app.
            </span>
            <button
              onClick={save}
              className="h-button shrink-0 rounded-md bg-btn px-3 text-white hover:bg-btn-hover active:bg-btn-active focus-visible:outline-2 focus-visible:outline-focus"
            >
              Reintentar
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
