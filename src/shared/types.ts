export type Note = {
  id: string
  title: string
  body: string
  notebookId: string
  notebook: string
  favorite: boolean
  deletedAt: number | null
  createdAt: number
  updatedAt: number
}

export type NoteChanges = { title: string; body: string }

export type Notebook = { id: string; name: string }

export type Api = {
  notes: {
    list: () => Promise<Note[]>
    create: (notebookId?: string) => Promise<Note>
    update: (id: string, changes: NoteChanges) => Promise<Note>
    move: (id: string, notebookId: string) => Promise<Note>
  }
  notebooks: {
    list: () => Promise<Notebook[]>
    create: (name: string) => Promise<Notebook>
  }
}
