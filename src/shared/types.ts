export type Tag = { id: string; name: string }

export const noteStatuses = ['none', 'active', 'onHold', 'completed', 'dropped'] as const
export type NoteStatus = (typeof noteStatuses)[number]

export type Note = {
  id: string
  title: string
  body: string
  notebookId: string
  notebook: string
  tags: Tag[]
  favorite: boolean
  status: NoteStatus
  deletedAt: number | null
  createdAt: number
  updatedAt: number
}

export type NoteChanges = { title: string; body: string }

export const notebookIcons = [
  'cube',
  'magic-wand',
  'bug',
  'gauge',
  'flask',
  'diamond',
  'test-tube',
  'broom',
  'megaphone',
  'signpost'
] as const
export type NotebookIcon = (typeof notebookIcons)[number]

export type Notebook = {
  id: string
  name: string
  parentId: string | null
  icon: NotebookIcon | null
}

export type TemplateResult = { notebooks: Notebook[]; tags: Tag[] }

/** Every notebook left, and the one that received the notes (null if there were none). */
export type DeleteNotebookResult = { notebooks: Notebook[]; notesTo: Notebook | null }

export type Api = {
  notes: {
    list: () => Promise<Note[]>
    create: (notebookId?: string) => Promise<Note>
    update: (id: string, changes: NoteChanges) => Promise<Note>
    /** Blocks until saved; only for when the page is closing. Returns whether it was saved. */
    updateSync: (id: string, changes: NoteChanges) => boolean
    move: (id: string, notebookId: string) => Promise<Note>
    tag: (id: string, tagId: string) => Promise<Note>
    untag: (id: string, tagId: string) => Promise<Note>
    favorite: (id: string, favorite: boolean) => Promise<Note>
    status: (id: string, status: NoteStatus) => Promise<Note>
    trash: (id: string) => Promise<Note>
    restore: (id: string) => Promise<Note>
    exportMarkdown: (title: string, body: string) => Promise<boolean>
  }
  clipboard: {
    writeText: (text: string) => Promise<void>
  }
  notebooks: {
    list: () => Promise<Notebook[]>
    create: (name: string, parentId?: string) => Promise<Notebook>
    createFromTemplate: (
      name: string,
      templateId: string,
      parentId?: string
    ) => Promise<TemplateResult>
    move: (id: string, parentId: string | null) => Promise<Notebook>
    rename: (id: string, name: string) => Promise<Notebook>
    delete: (id: string, notesTo?: string) => Promise<DeleteNotebookResult>
  }
  tags: {
    list: () => Promise<Tag[]>
    create: (name: string) => Promise<Tag>
    rename: (id: string, name: string) => Promise<Tag>
    delete: (id: string) => Promise<void>
  }
  trash: {
    list: () => Promise<Note[]>
    empty: () => Promise<number>
  }
}
