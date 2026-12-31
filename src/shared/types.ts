import type { ModelChoices, ModelId } from './models'

export type Tag = { id: string; name: string }

export type Agent = {
  id: string
  name: string
  instructions: string
  createdAt: number
  updatedAt: number
}

export type RequestStatus = 'draft' | 'working' | 'review' | 'accepted' | 'discarded'

export type AgentRequest = {
  id: string
  noteId: string
  agentId: string | null
  agentName: string
  prompt: string
  line: number
  original: string
  result: string | null
  status: RequestStatus
  /** Why the agent couldn't answer the last time it was sent, for a draft. */
  error: string | null
  startedAt: number | null
  durationMs: number | null
  finishedAt: number | null
  createdAt: number
  updatedAt: number
}

/** Where the paragraph of a request is now: its first line and its text. */
export type RequestPlace = { line: number; original: string }

export type RequestChanges = { prompt?: string } & Partial<RequestPlace>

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
  'signpost',
  'kanban',
  'lightbulb',
  'list-checks',
  'play',
  'eye',
  'check'
] as const
export type NotebookIcon = (typeof notebookIcons)[number]

export type Notebook = {
  id: string
  name: string
  parentId: string | null
  icon: NotebookIcon | null
  /** The one that takes the notes created without a notebook. It can be renamed: don't use its name. */
  inbox: boolean
}

/** The first notebook is the one asked for; the notes are the examples of the others. */
export type TemplateResult = { notebooks: Notebook[]; tags: Tag[]; notes: Note[] }

/** Every notebook left, and the one that received the notes (null if there were none). */
export type DeleteNotebookResult = { notebooks: Notebook[]; notesTo: Notebook | null }

/** Requests of a note that changed with its text: where they are now, and the ones to delete. */
export type UnsavedRequests = { moves: [id: string, place: RequestChanges][]; removals: string[] }

export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

export type Settings = {
  theme: Theme
  /** Name of the computer's user: the app has no accounts. */
  userName: string
  apiKey: ApiKeyStatus
  models: ModelChoices
  /** Version of the app. */
  version: string
}

/**
 * A new version of the app. `install`: already downloaded, the app restarts with it. `download`:
 * the person downloads and installs it.
 */
export type Update = { version: string; action: 'install' | 'download'; url: string }

/** `session`: this computer can't encrypt it, so it is only kept until the app closes. */
export type ApiKeyStatus = 'none' | 'saved' | 'session'

export type SaveKeyResult =
  { ok: true; apiKey: ApiKeyStatus } | { ok: false; reason: 'rejected' | 'offline' | 'unknown' }

/** A proposal that is now part of its note. */
export type AcceptedRequest = { note: Note; request: AgentRequest }

export type Api = {
  notes: {
    list: () => Promise<Note[]>
    create: (notebookId?: string) => Promise<Note>
    createFromTemplate: (templateId: string) => Promise<Note>
    update: (id: string, changes: NoteChanges) => Promise<Note>
    /** Blocks until saved; only for when the page is closing. Returns whether it was saved. */
    updateSync: (id: string, changes: NoteChanges, requests: UnsavedRequests) => boolean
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
  settings: {
    get: () => Promise<Settings>
    setTheme: (theme: Theme) => Promise<void>
    /** Checks the key with Claude and saves it only if it works. It can't be read back. */
    saveApiKey: (key: string) => Promise<SaveKeyResult>
    removeApiKey: () => Promise<void>
    /** Gives those agents the model; returns every choice. */
    setModel: (agentIds: string[], model: ModelId) => Promise<ModelChoices>
  }
  updates: {
    /** The new version there is, or null. */
    get: () => Promise<Update | null>
    /** Installs it, closing the app, or opens its download. */
    apply: () => Promise<void>
    /** Listens to new versions; returns how to stop listening. */
    onChanged: (listener: (update: Update) => void) => () => void
  }
  trash: {
    list: () => Promise<Note[]>
    empty: () => Promise<number>
  }
  agents: {
    list: () => Promise<Agent[]>
  }
  requests: {
    list: () => Promise<AgentRequest[]>
    create: (
      noteId: string,
      line: number,
      original: string,
      prompt: string
    ) => Promise<AgentRequest>
    /** A string changes what was asked, which picks the agent again. */
    update: (id: string, changes: string | RequestChanges) => Promise<AgentRequest>
    remove: (id: string) => Promise<void>
    /** Puts the proposal in the place of its paragraph; fails if the paragraph is gone. */
    accept: (id: string) => Promise<AcceptedRequest>
    /** Leaves the paragraph as it was. */
    discard: (id: string) => Promise<AgentRequest>
    /** Sends every draft to its agent and returns them, now working. */
    sendAll: () => Promise<AgentRequest[]>
    /** Sends only that draft; returns none if it can't be sent. */
    send: (id: string) => Promise<AgentRequest[]>
    /** Returns the ones that were working, now drafts again. */
    stopAll: () => Promise<AgentRequest[]>
    /** Listens to the requests that change on their own; returns how to stop listening. */
    onChanged: (listener: (requests: AgentRequest[]) => void) => () => void
  }
}
