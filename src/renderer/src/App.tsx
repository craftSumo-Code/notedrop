import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import { countNotes } from './lib/counts'
import { searchNotes } from './lib/search'
import { subtreeIds, withSubtreeCounts } from './lib/notebooks'
import type { Note, NoteChanges, Notebook, Tag } from '../../shared/types'

const SAVE_DELAY = 500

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
  if (notebook) {
    const ids = subtreeIds(notebooks, notebook.id)
    return active.filter((n) => ids.has(n.notebookId))
  }
  if (tag) {
    return active.filter((n) => n.tags.some((t) => t.id === tag.id))
  }
  return active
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
  return notebook?.name ?? tag?.name ?? 'Todas las notas'
}

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [selected, setSelected] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [failed, setFailed] = useState(false)
  const pending = useRef<{ id: string; changes: NoteChanges } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const selectedNotebook = notebooks.find((nb) => nb.id === selected)
  const selectedTag = tags.find((t) => t.id === selected)
  const viewNotes = notesIn(notes, selected, notebooks, selectedNotebook, selectedTag)
  const visibleNotes = searchNotes(viewNotes, query)
  const selectedNote = visibleNotes.find((n) => n.id === selectedId)

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [list, trash, books, tagList] = await Promise.all([
          window.api.notes.list(),
          window.api.trash.list(),
          window.api.notebooks.list(),
          window.api.tags.list()
        ])
        setNotes([...list, ...trash])
        setNotebooks(books)
        setTags(tagList)
        setSelectedId(list[0]?.id ?? null)
      } catch {
        setFailed(true)
      }
    }
    load()
  }, [])

  const save = async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    const current = pending.current
    pending.current = null
    if (!current) {
      return
    }

    const { id, updatedAt } = await window.api.notes.update(current.id, current.changes)
    setNotes((list) => withSaved(list, id, { updatedAt }))
  }

  const handleChange = (changes: Partial<NoteChanges>): void => {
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
    pending.current = { id: selectedNote.id, changes: next }
    setNotes((list) => list.map((n) => (n.id === selectedNote.id ? { ...n, ...next } : n)))

    if (timer.current) {
      clearTimeout(timer.current)
    }
    timer.current = setTimeout(save, SAVE_DELAY)
  }

  const handleCreate = async (): Promise<void> => {
    await save()
    let note = await window.api.notes.create(selectedNotebook?.id)
    if (selectedTag) {
      note = await window.api.notes.tag(note.id, selectedTag.id)
    }
    if (selected === 'favorites') {
      note = await window.api.notes.favorite(note.id, true)
    }
    setNotes((list) => [note, ...list])
    setSelectedId(note.id)
    setQuery('')
  }

  const handleSelect = (key: string): void => {
    setSelected(key)
    setQuery('')
    const notebook = notebooks.find((nb) => nb.id === key)
    const tag = tags.find((t) => t.id === key)
    setSelectedId(notesIn(notes, key, notebooks, notebook, tag)[0]?.id ?? null)
  }

  const handleCreateNotebook = async (name: string, parentId?: string): Promise<boolean> => {
    try {
      const notebook = await window.api.notebooks.create(name, parentId)
      setNotebooks((list) => [...list, notebook])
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

  const applyFlags = ({ id, favorite, deletedAt, updatedAt }: Note): void => {
    setNotes((list) => withSaved(list, id, { favorite, deletedAt, updatedAt }))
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

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar
          notebooks={notebooks}
          tags={tags}
          counts={withSubtreeCounts(countNotes(notes), notebooks)}
          selected={selected}
          onSelect={handleSelect}
          onCreateNotebook={handleCreateNotebook}
          onCreateTag={handleCreateTag}
        />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList
          title={titleOf(selected, selectedNotebook, selectedTag)}
          notes={visibleNotes}
          selectedId={selectedId}
          query={query}
          onSearch={setQuery}
          onSelect={setSelectedId}
          onCreate={handleCreate}
          onEmptyTrash={selected === 'trash' ? handleEmptyTrash : undefined}
        />
      </section>

      <main className="min-w-0 flex-1">
        {failed ? (
          <div className="flex h-full items-center justify-center text-faint">
            No se pudieron cargar las notas
          </div>
        ) : (
          <Editor
            note={selectedNote}
            notebooks={notebooks}
            tags={tags}
            onChange={handleChange}
            onMove={handleMove}
            onAddTag={handleAddTag}
            onRemoveTag={handleRemoveTag}
            onToggleFavorite={handleToggleFavorite}
            onTrash={handleTrash}
            onRestore={handleRestore}
          />
        )}
      </main>
    </div>
  )
}

export default App
