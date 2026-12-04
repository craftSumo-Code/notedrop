import { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import Editor from './components/Editor'
import type { Note } from '../../shared/types'

function App(): React.JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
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

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList notes={notes} selectedId={selectedId} onSelect={setSelectedId} />
      </section>

      <main className="min-w-0 flex-1">
        {failed ? (
          <div className="flex h-full items-center justify-center text-faint">
            No se pudieron cargar las notas
          </div>
        ) : (
          <Editor note={selectedNote} />
        )}
      </main>
    </div>
  )
}

export default App
