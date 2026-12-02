import { DropIcon, NotebookIcon, TrashIcon } from '@phosphor-icons/react'

function App(): React.JSX.Element {
  return (
    <div className="app">
      <aside className="sidebar">
        Sidebar
        <div className="flex gap-4 text-accent-500">
          <DropIcon />
          <NotebookIcon />
          <TrashIcon />
        </div>
      </aside>
      <section className="note-list">Lista de notas</section>
      <main className="editor">Editor</main>
    </div>
  )
}

export default App
