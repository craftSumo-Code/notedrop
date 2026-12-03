import { useState } from 'react'
import Sidebar from './components/Sidebar'
import NoteList from './components/NoteList'
import { notes } from './data/notes'
import Editor from './components/Editor'

function App(): React.JSX.Element {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0].id)
  const selectedNote = notes.find((n) => n.id === selectedId)

  return (
    <div className="flex h-full">
      <aside className="w-58 shrink-0 border-r border-border bg-surface p-3">
        <Sidebar />
      </aside>

      <section className="w-75 shrink-0 border-r border-border">
        <NoteList notes={notes} selectedId={selectedId} onSelect={setSelectedId} />
      </section>

      <main className="min-w-0 flex-1">
        <Editor note={selectedNote} />
      </main>
    </div>
  )
}

export default App
