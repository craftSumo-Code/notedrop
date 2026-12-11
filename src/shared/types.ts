export type Tag = { id: string; name: string }

export type Note = {
  id: string
  title: string
  body: string
  notebookId: string
  notebook: string
  tags: Tag[]
  favorite: boolean
  deletedAt: number | null
  createdAt: number
  updatedAt: number
}

export type NoteChanges = { title: string; body: string }

export type Notebook = { id: string; name: string; parentId: string | null }

export type Api = {
  notes: {
    list: () => Promise<Note[]>
    create: (notebookId?: string) => Promise<Note>
    update: (id: string, changes: NoteChanges) => Promise<Note>
    move: (id: string, notebookId: string) => Promise<Note>
    tag: (id: string, tagId: string) => Promise<Note>
    untag: (id: string, tagId: string) => Promise<Note>
    favorite: (id: string, favorite: boolean) => Promise<Note>
    trash: (id: string) => Promise<Note>
    restore: (id: string) => Promise<Note>
  }
  notebooks: {
    list: () => Promise<Notebook[]>
    create: (name: string, parentId?: string) => Promise<Notebook>
  }
  tags: {
    list: () => Promise<Tag[]>
    create: (name: string) => Promise<Tag>
  }
  trash: {
    list: () => Promise<Note[]>
    empty: () => Promise<number>
  }
}
