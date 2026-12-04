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

export type Api = {
  notes: {
    list: () => Promise<Note[]>
    create: () => Promise<Note>
    update: (id: string, changes: NoteChanges) => Promise<Note>
  }
}
