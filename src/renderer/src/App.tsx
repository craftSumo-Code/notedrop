import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { Note, NoteChanges, Notebook, Tag } from '../../shared/types'

const SAVE_DELAY = 500

function notesIn(notes: Note[], notebook?: Notebook, tag?: Tag): Note[] {
  if (notebook) {
    return notes.filter((n) => n.notebookId === notebook.id)
  }
  if (tag) {
    return notes.filter((n) => n.tags.some((t) => t.id === tag.id))
  }
  return notes
}

function withSaved(list: Note[], id: string, changes: Partial<Note>): Note[] {
  const updated = list.map((n) => (n.id === id ? { ...n, ...changes } : n))
  return updated.sort((a, b) => b.updatedAt - a.updatedAt)
}

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [selected, setSelected] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const pending = useRef<{ id: string; changes: NoteChanges } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const selectedNotebook = notebooks.find((nb) => nb.id === selected)
  const selectedTag = tags.find((t) => t.id === selected)
  const visibleNotes = notesIn(notes, selectedNotebook, selectedTag)
  const selectedNote = visibleNotes.find((n) => n.id === selectedId)

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [list, books, tagList] = await Promise.all([
          window.api.notes.list(),
          window.api.notebooks.list(),
          window.api.tags.list()
        ])
        setNotes(list)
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
    setNotes((list) => [note, ...list])
    setSelectedId(note.id)
  }

  const handleSelect = (key: string): void => {
    setSelected(key)
    const notebook = notebooks.find((nb) => nb.id === key)
    const tag = tags.find((t) => t.id === key)
    setSelectedId(notesIn(notes, notebook, tag)[0]?.id ?? null)
  }

  const handleCreateNotebook = async (name: string): Promise<boolean> => {
    try {
      const notebook = await window.api.notebooks.create(name)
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

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar
          notebooks={notebooks}
          tags={tags}
          selected={selected}
          onSelect={handleSelect}
          onCreateNotebook={handleCreateNotebook}
          onCreateTag={handleCreateTag}
        />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList
          title={selectedNotebook?.name ?? selectedTag?.name ?? 'Todas las notas'}
          notes={visibleNotes}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onCreate={handleCreate}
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
          />
        )}
      </main>
    </div>
  )
}

export default App
