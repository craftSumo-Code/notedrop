import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const notebooks = ['Trabajo', 'Proyectos', 'Personal', 'Ideas']

const tags = ['electron', 'laravel', 'ideas', 'todo']

const notes = [
  {
    title: 'Setup de Electron con Vite',
    body: 'Pasos para crear el proyecto con electron-vite, React y TypeScript, y levantarlo en modo desarrollo.',
    notebook: 'Proyectos',
    age: 5 * MINUTE
  },
  {
    title: 'Ideas para la búsqueda',
    body: 'Indexar títulos y contenido, filtros por etiqueta y notebook, resaltar coincidencias.',
    notebook: 'Ideas',
    age: 2 * HOUR
  },
  {
    title: 'Checklist de deploy',
    body: 'Revisar variables de entorno, correr migraciones, limpiar caché y verificar logs.',
    notebook: 'Trabajo',
    age: DAY
  },
  {
    title: 'Lecturas pendientes',
    body: 'Artículos sobre sincronización offline-first, CRDT y PouchDB con CouchDB.',
    notebook: 'Personal',
    age: 5 * DAY
  }
]

const insertNotebookSql = `
  INSERT INTO notebooks (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
`

const insertTagSql = `
  INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
`

const insertNoteSql = `
  INSERT INTO notes (id, notebook_id, title, body, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
`

function count(db: Database.Database, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }
  return row.n
}

export function seedIfEmpty(db: Database.Database, now: number): void {
  const insertNotebook = db.prepare(insertNotebookSql)
  const insertTag = db.prepare(insertTagSql)
  const insertNote = db.prepare(insertNoteSql)

  db.transaction(() => {
    if (count(db, 'notes') > 0 || count(db, 'notebooks') > 0 || count(db, 'tags') > 0) {
      return
    }

    const notebookIds = new Map<string, string>()
    for (const name of notebooks) {
      const id = randomUUID()
      notebookIds.set(name, id)
      insertNotebook.run(id, name, now, now)
    }

    for (const name of tags) {
      insertTag.run(randomUUID(), name, now, now)
    }

    for (const note of notes) {
      const notebookId = notebookIds.get(note.notebook)
      const time = now - note.age
      insertNote.run(randomUUID(), notebookId, note.title, note.body, time, time)
    }
  })()
}
