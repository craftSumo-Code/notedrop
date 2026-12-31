import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { WRITER } from '../../shared/writer'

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

const agents = [
  {
    name: 'Resumidor',
    instructions:
      'Resumí el párrafo en una sola oración. Usá mis palabras y no agregues datos que no estén en la nota.'
  },
  {
    name: 'Corrector',
    instructions: 'Corregí la ortografía y la puntuación, sin cambiar lo que dice.'
  },
  { name: 'Ideas', instructions: 'Proponé opciones para decidir lo que falta.' },
  { name: 'Organizador', instructions: 'Pasá el texto a una checklist.' }
]

// Its words also pick the agent: common ones would take the requests meant for others
const writer = { name: WRITER, instructions: 'Redactá un texto completo a partir de una idea.' }

// The agents that came with each PRAGMA user_version: the ones up to it were already created once
const agentsByVersion = [agents, [writer]]

const insertAgentSql = `
  INSERT OR IGNORE INTO agents (id, name, instructions, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
`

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

/** Deleted sample agents stay deleted: the mark, not the table contents, decides. */
export function seedAgentsOnce(db: Database.Database, now: number): void {
  const version = db.pragma('user_version', { simple: true }) as number
  if (version >= agentsByVersion.length) {
    return
  }

  const insertAgent = db.prepare(insertAgentSql)
  for (const agent of agentsByVersion.slice(version).flat()) {
    insertAgent.run(randomUUID(), agent.name, agent.instructions, now, now)
  }
  db.pragma(`user_version = ${agentsByVersion.length}`)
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
