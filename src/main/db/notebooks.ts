import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import type { Notebook } from '../../shared/types'

type NotebookRow = { id: string; name: string; parent_id: string | null }

const listSql = `
  SELECT id, name, parent_id FROM notebooks ORDER BY created_at, rowid
`

const byNameSql = `
  SELECT id FROM notebooks WHERE name = ?
`

const byIdSql = `
  SELECT id FROM notebooks WHERE id = ?
`

const rowByIdSql = `
  SELECT id, name, parent_id FROM notebooks WHERE id = ?
`

const parentOfSql = `
  SELECT parent_id FROM notebooks WHERE id = ?
`

const moveSql = `
  UPDATE notebooks SET parent_id = ?, updated_at = ? WHERE id = ?
`

const insertSql = `
  INSERT INTO notebooks (id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
`

export function listNotebooks(db: Database.Database): Notebook[] {
  const rows = db.prepare(listSql).all() as NotebookRow[]
  return rows.map((row) => ({ id: row.id, name: row.name, parentId: row.parent_id }))
}

export function createNotebook(
  db: Database.Database,
  name: string,
  now = Date.now(),
  parentId?: string
): Notebook {
  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }

  if (db.prepare(byNameSql).get(clean)) {
    throw new Error('Ya existe ese notebook')
  }

  if (parentId && !db.prepare(byIdSql).get(parentId)) {
    throw new Error('Notebook padre no encontrado')
  }

  const id = randomUUID()
  const parent = parentId ?? null
  db.prepare(insertSql).run(id, clean, parent, now, now)

  return { id, name: clean, parentId: parent }
}

export function moveNotebook(
  db: Database.Database,
  id: string,
  parentId: string | null,
  now = Date.now()
): Notebook {
  const row = db.prepare(rowByIdSql).get(id) as NotebookRow | undefined
  if (!row) {
    throw new Error('Notebook no encontrado')
  }

  if (parentId !== null) {
    if (!db.prepare(byIdSql).get(parentId)) {
      throw new Error('Notebook padre no encontrado')
    }

    // Walk up from the new parent: finding the notebook itself means a cycle
    let current: string | null = parentId
    while (current) {
      if (current === id) {
        throw new Error('No se puede mover un notebook dentro de sí mismo')
      }
      const parent = db.prepare(parentOfSql).get(current) as { parent_id: string | null }
      current = parent?.parent_id ?? null
    }
  }

  db.prepare(moveSql).run(parentId, now, id)

  return { id: row.id, name: row.name, parentId }
}
