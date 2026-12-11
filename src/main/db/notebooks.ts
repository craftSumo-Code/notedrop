import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { notebookIcons } from '../../shared/types'
import type { Notebook, NotebookIcon, TemplateResult } from '../../shared/types'
import { findTemplate } from '../../shared/notebookTemplates'
import { ensureTag } from './tags'

type NotebookRow = { id: string; name: string; parent_id: string | null; icon: string | null }

const listSql = `
  SELECT id, name, parent_id, icon FROM notebooks ORDER BY created_at, rowid
`

const siblingByNameSql = `
  SELECT id FROM notebooks WHERE name = ? AND parent_id IS ? AND id IS NOT ?
`

const byIdSql = `
  SELECT id FROM notebooks WHERE id = ?
`

const rowByIdSql = `
  SELECT id, name, parent_id, icon FROM notebooks WHERE id = ?
`

const parentOfSql = `
  SELECT parent_id FROM notebooks WHERE id = ?
`

const moveSql = `
  UPDATE notebooks SET parent_id = ?, updated_at = ? WHERE id = ?
`

const insertSql = `
  INSERT INTO notebooks (id, name, parent_id, icon, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
`

function toIcon(value: string | null): NotebookIcon | null {
  return notebookIcons.find((icon) => icon === value) ?? null
}

function toNotebook(row: NotebookRow): Notebook {
  return { id: row.id, name: row.name, parentId: row.parent_id, icon: toIcon(row.icon) }
}

export function listNotebooks(db: Database.Database): Notebook[] {
  const rows = db.prepare(listSql).all() as NotebookRow[]
  return rows.map(toNotebook)
}

export function createNotebook(
  db: Database.Database,
  name: string,
  now = Date.now(),
  parentId?: string,
  icon: NotebookIcon | null = null
): Notebook {
  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }

  if (parentId && !db.prepare(byIdSql).get(parentId)) {
    throw new Error('Notebook padre no encontrado')
  }

  const parent = parentId ?? null
  if (db.prepare(siblingByNameSql).get(clean, parent, null)) {
    throw new Error('Ya existe ese notebook')
  }

  const id = randomUUID()
  db.prepare(insertSql).run(id, clean, parent, icon, now, now)

  return { id, name: clean, parentId: parent, icon }
}

/** Creates the notebook, its child notebooks and the template's tags (reusing existing ones). */
export function createNotebookFromTemplate(
  db: Database.Database,
  name: string,
  templateId: string,
  now = Date.now(),
  parentId?: string
): TemplateResult {
  const template = findTemplate(templateId)
  if (!template) {
    throw new Error('Plantilla no encontrada')
  }

  return db.transaction(() => {
    const root = createNotebook(db, name, now, parentId, template.icon)
    const children = template.notebooks.map((child) =>
      createNotebook(db, child.name, now, root.id, child.icon)
    )
    const tags = template.tags.map((tag) => ensureTag(db, tag, now))
    return { notebooks: [root, ...children], tags }
  })()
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

  if (db.prepare(siblingByNameSql).get(row.name, parentId, id)) {
    throw new Error('Ya existe un notebook con ese nombre ahí')
  }

  db.prepare(moveSql).run(parentId, now, id)

  return toNotebook({ ...row, parent_id: parentId })
}
