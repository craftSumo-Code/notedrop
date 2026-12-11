import { mkdirSync } from 'fs'
import { dirname } from 'path'
import Database from 'better-sqlite3'
import { schema } from './schema'
import { seedIfEmpty } from './seed'

function migrate(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(notebooks)').all() as { name: string }[]
  if (!columns.some((c) => c.name === 'parent_id')) {
    db.exec('ALTER TABLE notebooks ADD COLUMN parent_id TEXT REFERENCES notebooks(id)')
  }

  const noteColumns = db.prepare('PRAGMA table_info(notes)').all() as { name: string }[]
  if (!noteColumns.some((c) => c.name === 'status')) {
    db.exec(`
      ALTER TABLE notes ADD COLUMN status TEXT NOT NULL DEFAULT 'none'
        CHECK (status IN ('none', 'active', 'onHold', 'completed', 'dropped'))
    `)
  }
}

export function openDatabase(path: string, now = Date.now()): Database.Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true })
  }

  const db = new Database(path)
  db.pragma('foreign_keys = ON')
  db.exec(schema)
  migrate(db)
  seedIfEmpty(db, now)
  return db
}
