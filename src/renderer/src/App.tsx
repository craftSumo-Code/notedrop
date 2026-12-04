import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { Note, NoteChanges } from '../../shared/types'

const SAVE_DELAY = 500

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const pending = useRef<{ id: string; changes: NoteChanges } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const selectedNote = notes.find((n) => n.id === selectedId)

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const list = await window.api.notes.list()
        setNotes(list)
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
    const note = await window.api.notes.create()
    setNotes((list) => [note, ...list])
    setSelectedId(note.id)
  }

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList
          notes={notes}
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
          <Editor note={selectedNote} onChange={handleChange} />
        )}
      </main>
    </div>
  )
}

export default App
