import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { Note, NoteChanges, Notebook } from '../../shared/types'

const SAVE_DELAY = 500

function notesIn(notes: Note[], notebook: Notebook | undefined): Note[] {
  return notebook ? notes.filter((n) => n.notebookId === notebook.id) : notes
}

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [selected, setSelected] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const pending = useRef<{ id: string; changes: NoteChanges } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const selectedNotebook = notebooks.find((nb) => nb.id === selected)
  const visibleNotes = notesIn(notes, selectedNotebook)
  const selectedNote = visibleNotes.find((n) => n.id === selectedId)

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [list, books] = await Promise.all([
          window.api.notes.list(),
          window.api.notebooks.list()
        ])
        setNotes(list)
        setNotebooks(books)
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
    setNotes((list) => {
      const updated = list.map((n) => (n.id === id ? { ...n, updatedAt } : n))
      return updated.sort((a, b) => b.updatedAt - a.updatedAt)
    })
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
    const note = await window.api.notes.create(selectedNotebook?.id)
    setNotes((list) => [note, ...list])
    setSelectedId(note.id)
  }

  const handleSelect = (key: string): void => {
    setSelected(key)
    const list = notesIn(
      notes,
      notebooks.find((nb) => nb.id === key)
    )
    setSelectedId(list[0]?.id ?? null)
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

  const handleMove = async (notebookId: string): Promise<void> => {
    if (!selectedNote || selectedNote.notebookId === notebookId) {
      return
    }

    try {
      const moved = await window.api.notes.move(selectedNote.id, notebookId)
      setNotes((list) => {
        const updated = list.map((n) => {
          if (n.id !== moved.id) {
            return n
          }
          return {
            ...n,
            notebookId: moved.notebookId,
            notebook: moved.notebook,
            updatedAt: moved.updatedAt
          }
        })
        return updated.sort((a, b) => b.updatedAt - a.updatedAt)
      })
    } catch {
      // Si falla, la nota queda como estaba en pantalla.
    }
  }

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar
          notebooks={notebooks}
          selected={selected}
          onSelect={handleSelect}
          onCreateNotebook={handleCreateNotebook}
        />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList
          title={selectedNotebook?.name ?? 'Todas las notas'}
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
            onChange={handleChange}
            onMove={handleMove}
          />
        )}
      </main>
    </div>
  )
}

export default App
