import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import type { Note, NoteChanges } from '../../shared/types'

type NoteRow = {
  id: string
  title: string
  body: string
  notebook_id: string
  notebook: string
  favorite: number
  deleted_at: number | null
  created_at: number
  updated_at: number
}

const selectSql = `
  SELECT notes.id, notes.title, notes.body, notes.notebook_id, notebooks.name AS notebook,
    notes.favorite, notes.deleted_at, notes.created_at, notes.updated_at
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

const firstNotebookSql = `
  SELECT id FROM notebooks ORDER BY created_at, rowid LIMIT 1
`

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

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    notebookId: row.notebook_id,
    notebook: row.notebook,
    favorite: row.favorite === 1,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function listNotes(db: Database.Database): Note[] {
  const rows = db.prepare(listSql).all() as NoteRow[]

  return rows.map(toNote)
}

export function getNote(db: Database.Database, id: string): Note | undefined {
  const row = db.prepare(getSql).get(id) as NoteRow | undefined

  return row ? toNote(row) : undefined
}

function findNotebook(db: Database.Database, id: string): { id: string } {
  const notebook = db.prepare(notebookByIdSql).get(id) as { id: string } | undefined
  if (!notebook) {
    throw new Error('Notebook no encontrado')
  }

  return notebook
}

function firstNotebook(db: Database.Database): { id: string } {
  const notebook = db.prepare(firstNotebookSql).get() as { id: string } | undefined
  if (!notebook) {
    throw new Error('No hay notebooks')
  }

  return notebook
}

export function createNote(db: Database.Database, now = Date.now(), notebookId?: string): Note {
  const notebook = notebookId ? findNotebook(db, notebookId) : firstNotebook(db)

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
