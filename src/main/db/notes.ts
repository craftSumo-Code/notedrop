import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { findNoteTemplate } from '../../shared/noteTemplates'
import { noteStatuses } from '../../shared/types'
import type { Note, NoteChanges, NoteStatus, Tag } from '../../shared/types'

type NoteRow = {
  id: string
  title: string
  body: string
  notebook_id: string
  notebook: string
  favorite: number
  status: NoteStatus
  deleted_at: number | null
  created_at: number
  updated_at: number
}

type NoteTagRow = { note_id: string; id: string; name: string }

const selectSql = `
  SELECT notes.id, notes.title, notes.body, notes.notebook_id, notebooks.name AS notebook,
    notes.favorite, notes.status, notes.deleted_at, notes.created_at, notes.updated_at
  FROM notes
  JOIN notebooks ON notebooks.id = notes.notebook_id
`

const listSql = `
  ${selectSql}
  WHERE notes.deleted_at IS NULL
  ORDER BY notes.updated_at DESC
`

const getSql = `
  ${selectSql}
  WHERE notes.id = ?
`

const tagsSelectSql = `
  SELECT note_tags.note_id, tags.id, tags.name
  FROM note_tags
  JOIN tags ON tags.id = note_tags.tag_id
`

const allTagsSql = `
  ${tagsSelectSql}
  ORDER BY tags.created_at, tags.rowid
`

const noteTagsSql = `
  ${tagsSelectSql}
  WHERE note_tags.note_id = ?
  ORDER BY tags.created_at, tags.rowid
`

const inboxSql = 'SELECT id FROM notebooks WHERE inbox = 1'

const notebookByIdSql = 'SELECT id FROM notebooks WHERE id = ?'

const insertNoteSql = `
  INSERT INTO notes (id, notebook_id, created_at, updated_at) VALUES (?, ?, ?, ?)
`

const updateNoteSql = `
  UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?
`

const moveNoteSql = `
  UPDATE notes SET notebook_id = ?, updated_at = ? WHERE id = ?
`

const trashListSql = `
  ${selectSql}
  WHERE notes.deleted_at IS NOT NULL
  ORDER BY notes.updated_at DESC
`

const favoriteSql = `
  UPDATE notes SET favorite = ?, updated_at = ? WHERE id = ?
`

const statusSql = `
  UPDATE notes SET status = ?, updated_at = ? WHERE id = ?
`

const trashNoteSql = `
  UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL
`

const restoreNoteSql = `
  UPDATE notes SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL
`

const emptyTrashSql = `
  DELETE FROM notes WHERE deleted_at IS NOT NULL
`

function toTag(row: NoteTagRow): Tag {
  return { id: row.id, name: row.name }
}

function toNote(row: NoteRow, tags: Tag[]): Note {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    notebookId: row.notebook_id,
    notebook: row.notebook,
    tags,
    favorite: row.favorite === 1,
    status: row.status,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function notesFrom(db: Database.Database, sql: string): Note[] {
  const rows = db.prepare(sql).all() as NoteRow[]
  const tagRows = db.prepare(allTagsSql).all() as NoteTagRow[]
  const byNote = new Map<string, Tag[]>()
  for (const tagRow of tagRows) {
    const tags = byNote.get(tagRow.note_id) ?? []
    tags.push(toTag(tagRow))
    byNote.set(tagRow.note_id, tags)
  }

  return rows.map((row) => toNote(row, byNote.get(row.id) ?? []))
}

export function listNotes(db: Database.Database): Note[] {
  return notesFrom(db, listSql)
}

export function listTrash(db: Database.Database): Note[] {
  return notesFrom(db, trashListSql)
}

export function getNote(db: Database.Database, id: string): Note | undefined {
  const row = db.prepare(getSql).get(id) as NoteRow | undefined
  if (!row) {
    return undefined
  }

  const tagRows = db.prepare(noteTagsSql).all(id) as NoteTagRow[]
  return toNote(row, tagRows.map(toTag))
}

function findNotebook(db: Database.Database, id: string): { id: string } {
  const notebook = db.prepare(notebookByIdSql).get(id) as { id: string } | undefined
  if (!notebook) {
    throw new Error('Notebook no encontrado')
  }

  return notebook
}

function findInbox(db: Database.Database): { id: string } {
  const notebook = db.prepare(inboxSql).get() as { id: string } | undefined
  if (!notebook) {
    throw new Error('Falta el Inbox')
  }

  return notebook
}

export function createNote(db: Database.Database, now = Date.now(), notebookId?: string): Note {
  const notebook = notebookId ? findNotebook(db, notebookId) : findInbox(db)

  const id = randomUUID()
  db.prepare(insertNoteSql).run(id, notebook.id, now, now)

  return getNote(db, id) as Note
}

export function updateNote(
  db: Database.Database,
  id: string,
  changes: NoteChanges,
  now = Date.now()
): Note {
  const result = db.prepare(updateNoteSql).run(changes.title, changes.body, now, id)
  if (result.changes === 0) {
    throw new Error('Nota no encontrada')
  }

  return getNote(db, id) as Note
}

/** Creates a note, in the Inbox, with the title and the text of the template. */
export function createNoteFromTemplate(
  db: Database.Database,
  templateId: string,
  now = Date.now()
): Note {
  const template = findNoteTemplate(templateId)
  if (!template) {
    throw new Error('Plantilla no encontrada')
  }

  const date = new Date(now).toLocaleDateString('es', { day: 'numeric', month: 'long' })
  return db.transaction(() => {
    const { id } = createNote(db, now)
    return updateNote(db, id, { title: template.title(date), body: template.body(date) }, now)
  })()
}

export function moveNote(
  db: Database.Database,
  id: string,
  notebookId: string,
  now = Date.now()
): Note {
  findNotebook(db, notebookId)

  const result = db.prepare(moveNoteSql).run(notebookId, now, id)
  if (result.changes === 0) {
    throw new Error('Nota no encontrada')
  }

  return getNote(db, id) as Note
}

export function setFavorite(
  db: Database.Database,
  id: string,
  favorite: boolean,
  now = Date.now()
): Note {
  const note = getNote(db, id)
  if (!note) {
    throw new Error('Nota no encontrada')
  }

  if (note.favorite !== favorite) {
    db.prepare(favoriteSql).run(favorite ? 1 : 0, now, id)
  }

  return getNote(db, id) as Note
}

export function setStatus(
  db: Database.Database,
  id: string,
  status: NoteStatus,
  now = Date.now()
): Note {
  if (!noteStatuses.includes(status)) {
    throw new Error('Estado no válido')
  }

  const note = getNote(db, id)
  if (!note) {
    throw new Error('Nota no encontrada')
  }

  if (note.status !== status) {
    db.prepare(statusSql).run(status, now, id)
  }

  return getNote(db, id) as Note
}

export function trashNote(db: Database.Database, id: string, now = Date.now()): Note {
  if (!getNote(db, id)) {
    throw new Error('Nota no encontrada')
  }

  db.prepare(trashNoteSql).run(now, now, id)
  return getNote(db, id) as Note
}

export function restoreNote(db: Database.Database, id: string, now = Date.now()): Note {
  if (!getNote(db, id)) {
    throw new Error('Nota no encontrada')
  }

  db.prepare(restoreNoteSql).run(now, id)
  return getNote(db, id) as Note
}

export function emptyTrash(db: Database.Database): number {
  return db.prepare(emptyTrashSql).run().changes
}
