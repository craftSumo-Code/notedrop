import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import type { Note, Tag } from '../../shared/types'
import { getNote } from './notes'

type TagRow = { id: string; name: string }

const listSql = `
  SELECT id, name FROM tags ORDER BY created_at, rowid
`

const byIdSql = `
  SELECT id FROM tags WHERE id = ?
`

const byNameSql = `
  SELECT id FROM tags WHERE name = ?
`

const insertSql = `
  INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
`

const renameSql = `
  UPDATE tags SET name = ?, updated_at = ? WHERE id = ?
`

const deleteSql = `
  DELETE FROM tags WHERE id = ?
`

const insertNoteTagSql = `
  INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)
`

const deleteNoteTagSql = `
  DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?
`

const touchNoteSql = `
  UPDATE notes SET updated_at = ? WHERE id = ?
`

export function listTags(db: Database.Database): Tag[] {
  return db.prepare(listSql).all() as TagRow[]
}

export function createTag(db: Database.Database, name: string, now = Date.now()): Tag {
  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }

  if (db.prepare(byNameSql).get(clean)) {
    throw new Error('Ya existe esa etiqueta')
  }

  const id = randomUUID()
  db.prepare(insertSql).run(id, clean, now, now)

  return { id, name: clean }
}

export function renameTag(db: Database.Database, id: string, name: string, now = Date.now()): Tag {
  if (!db.prepare(byIdSql).get(id)) {
    throw new Error('Etiqueta no encontrada')
  }

  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }

  const existing = db.prepare(byNameSql).get(clean) as { id: string } | undefined
  if (existing && existing.id !== id) {
    throw new Error('Ya existe esa etiqueta')
  }

  if (!existing) {
    db.prepare(renameSql).run(clean, now, id)
  }

  return { id, name: clean }
}

/** Notes only lose the tag (note_tags cascades). */
export function deleteTag(db: Database.Database, id: string): void {
  if (db.prepare(deleteSql).run(id).changes === 0) {
    throw new Error('Etiqueta no encontrada')
  }
}

/** Returns the tag with that name, creating it if it doesn't exist. */
export function ensureTag(db: Database.Database, name: string, now = Date.now()): Tag {
  const existing = db.prepare(byNameSql).get(name.trim()) as { id: string } | undefined
  if (existing) {
    return { id: existing.id, name: name.trim() }
  }
  return createTag(db, name, now)
}

export function tagNote(
  db: Database.Database,
  noteId: string,
  tagId: string,
  now = Date.now()
): Note {
  if (!getNote(db, noteId)) {
    throw new Error('Nota no encontrada')
  }
  if (!db.prepare(byIdSql).get(tagId)) {
    throw new Error('Etiqueta no encontrada')
  }

  const result = db.prepare(insertNoteTagSql).run(noteId, tagId)
  if (result.changes > 0) {
    db.prepare(touchNoteSql).run(now, noteId)
  }

  return getNote(db, noteId) as Note
}

export function untagNote(
  db: Database.Database,
  noteId: string,
  tagId: string,
  now = Date.now()
): Note {
  if (!getNote(db, noteId)) {
    throw new Error('Nota no encontrada')
  }

  const result = db.prepare(deleteNoteTagSql).run(noteId, tagId)
  if (result.changes > 0) {
    db.prepare(touchNoteSql).run(now, noteId)
  }

  return getNote(db, noteId) as Note
}
