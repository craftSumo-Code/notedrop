import type Database from 'better-sqlite3'
import type { Note } from '../../shared/types'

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

const listSql = `
  SELECT notes.id, notes.title, notes.body, notes.notebook_id, notebooks.name AS notebook,
    notes.favorite, notes.deleted_at, notes.created_at, notes.updated_at
  FROM notes
  JOIN notebooks ON notebooks.id = notes.notebook_id
  WHERE notes.deleted_at IS NULL
  ORDER BY notes.updated_at DESC
`

export function listNotes(db: Database.Database): Note[] {
  const rows = db.prepare(listSql).all() as NoteRow[]

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    notebookId: row.notebook_id,
    notebook: row.notebook,
    favorite: row.favorite === 1,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }))
}
