import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { openDatabase } from './index'
import { createNote, listNotes, updateNote } from './notes'
import { seedIfEmpty } from './seed'

const NOW = 1_800_000_000_000

const tablesSql = `SELECT name FROM sqlite_master WHERE type = 'table'`

const insertNoteSql = `
  INSERT INTO notes (id, notebook_id, created_at, updated_at) VALUES (?, ?, ?, ?)
`

function count(db: Database.Database, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }
  return row.n
}

describe('base de datos', () => {
  let db: Database.Database

  beforeEach(() => {
    db = openDatabase(':memory:', NOW)
  })

  afterEach(() => {
    db.close()
  })

  it('crea las tablas', () => {
    const rows = db.prepare(tablesSql).all() as { name: string }[]
    const names = rows.map((row) => row.name)

    expect(names).toEqual(expect.arrayContaining(['notes', 'notebooks', 'tags', 'note_tags']))
  })

  it('carga los datos de ejemplo en una base vacía', () => {
    expect(listNotes(db).map((note) => note.title)).toEqual([
      'Setup de Electron con Vite',
      'Ideas para la búsqueda',
      'Checklist de deploy',
      'Lecturas pendientes'
    ])
    expect(count(db, 'notebooks')).toBe(4)
    expect(count(db, 'tags')).toBe(4)
  })

  it('no repite los datos de ejemplo', () => {
    seedIfEmpty(db, NOW)

    expect(listNotes(db)).toHaveLength(4)
  })

  it('no carga ejemplos si ya hay datos', () => {
    db.prepare('DELETE FROM notes').run()
    seedIfEmpty(db, NOW)

    expect(listNotes(db)).toHaveLength(0)
  })

  it('devuelve la nota con su notebook y tipos', () => {
    const [first] = listNotes(db)

    expect(first.notebook).toBe('Proyectos')
    expect(first.favorite).toBe(false)
    expect(first.deletedAt).toBeNull()
    expect(first.updatedAt).toBe(NOW - 300_000)
  })

  it('no lista las notas borradas', () => {
    const remove = db.prepare('UPDATE notes SET deleted_at = ? WHERE title = ?')
    remove.run(NOW, 'Checklist de deploy')
    const titles = listNotes(db).map((note) => note.title)

    expect(titles).toHaveLength(3)
    expect(titles).not.toContain('Checklist de deploy')
  })

  it('rechaza un notebook que no existe', () => {
    const insert = db.prepare(insertNoteSql)

    expect(() => insert.run('nota-x', 'x', NOW, NOW)).toThrow(/FOREIGN KEY/)
  })

  it('crea una nota vacía en el primer notebook', () => {
    const note = createNote(db, NOW + 1_000)
    const notes = listNotes(db)

    expect(note.title).toBe('')
    expect(note.body).toBe('')
    expect(note.notebook).toBe('Trabajo')
    expect(note.favorite).toBe(false)
    expect(note.deletedAt).toBeNull()
    expect(note.createdAt).toBe(NOW + 1_000)
    expect(note.updatedAt).toBe(NOW + 1_000)
    expect(notes).toHaveLength(5)
    expect(notes[0].id).toBe(note.id)
  })

  it('no crea notas sin notebooks', () => {
    db.prepare('DELETE FROM notes').run()
    db.prepare('DELETE FROM notebooks').run()

    expect(() => createNote(db, NOW)).toThrow(/No hay notebooks/)
  })

  it('guarda título y texto y cambia updated_at', () => {
    const notes = listNotes(db)
    const { id } = notes[notes.length - 1]
    const changes = { title: 'Lecturas de diciembre', body: 'CRDT' }
    const saved = updateNote(db, id, changes, NOW + 60_000)
    const [first] = listNotes(db)

    expect(saved.title).toBe('Lecturas de diciembre')
    expect(saved.body).toBe('CRDT')
    expect(saved.updatedAt).toBe(NOW + 60_000)
    expect(saved.createdAt).toBe(NOW - 5 * 24 * 3_600_000)
    expect(first.id).toBe(id)
    expect(first.title).toBe('Lecturas de diciembre')
    expect(first.body).toBe('CRDT')
  })

  it('no guarda una nota que no existe', () => {
    const changes = { title: 'a', body: 'b' }

    expect(() => updateNote(db, 'x', changes, NOW)).toThrow(/Nota no encontrada/)
  })
})
