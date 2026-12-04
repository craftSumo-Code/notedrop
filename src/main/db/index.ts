import { mkdirSync } from 'fs'
import { dirname } from 'path'
import Database from 'better-sqlite3'
import { schema } from './schema'
import { seedIfEmpty } from './seed'

export function openDatabase(path: string, now = Date.now()): Database.Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true })
  }

  const db = new Database(path)
  db.pragma('foreign_keys = ON')
  db.exec(schema)
  seedIfEmpty(db, now)
  return db
}
