import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import type { Notebook } from '../../shared/types'

type NotebookRow = { id: string; name: string }

const listSql = `
  SELECT id, name FROM notebooks ORDER BY created_at, rowid
`

const byNameSql = `
  SELECT id FROM notebooks WHERE name = ?
`

const insertSql = `
  INSERT INTO notebooks (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
`

export function listNotebooks(db: Database.Database): Notebook[] {
  return db.prepare(listSql).all() as NotebookRow[]
}

export function createNotebook(db: Database.Database, name: string, now = Date.now()): Notebook {
  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }

  if (db.prepare(byNameSql).get(clean)) {
    throw new Error('Ya existe ese notebook')
  }

  const id = randomUUID()
  db.prepare(insertSql).run(id, clean, now, now)

  return { id, name: clean }
}
