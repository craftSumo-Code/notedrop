import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { notebookIcons } from '../../shared/types'
import type {
  DeleteNotebookResult,
  Notebook,
  NotebookIcon,
  TemplateResult
} from '../../shared/types'
import { findTemplate } from '../../shared/notebookTemplates'
import { createNote, setStatus, updateNote } from './notes'
import { ensureTag } from './tags'

type NotebookRow = {
  id: string
  name: string
  parent_id: string | null
  icon: string | null
  inbox: number
}

const INBOX_NAME = 'Inbox'

const listSql = `
  SELECT id, name, parent_id, icon, inbox FROM notebooks ORDER BY inbox DESC, created_at, rowid
`

const siblingByNameSql = `
  SELECT id FROM notebooks WHERE name = ? AND parent_id IS ? AND id IS NOT ?
`

const byIdSql = `
  SELECT id FROM notebooks WHERE id = ?
`

const rowByIdSql = `
  SELECT id, name, parent_id, icon, inbox FROM notebooks WHERE id = ?
`

const parentOfSql = `
  SELECT parent_id FROM notebooks WHERE id = ?
`

const inboxSql = `
  SELECT id FROM notebooks WHERE inbox = 1
`

const markInboxSql = `
  UPDATE notebooks SET inbox = 1 WHERE id = ?
`

const moveSql = `
  UPDATE notebooks SET parent_id = ?, updated_at = ? WHERE id = ?
`

const renameSql = `
  UPDATE notebooks SET name = ?, updated_at = ? WHERE id = ?
`

const childrenSql = `
  SELECT id, name, parent_id, icon, inbox FROM notebooks WHERE parent_id = ? ORDER BY created_at, rowid
`

const liftSql = `
  UPDATE notebooks SET name = ?, parent_id = ?, updated_at = ? WHERE id = ?
`

const deleteSql = `
  DELETE FROM notebooks WHERE id = ?
`

const hasNotesSql = `
  SELECT 1 FROM notes WHERE notebook_id = ? LIMIT 1
`

const moveNotesSql = `
  UPDATE notes SET notebook_id = ? WHERE notebook_id = ?
`

const insertSql = `
  INSERT INTO notebooks (id, name, parent_id, icon, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
`

function toIcon(value: string | null): NotebookIcon | null {
  return notebookIcons.find((icon) => icon === value) ?? null
}

function toNotebook(row: NotebookRow): Notebook {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    icon: toIcon(row.icon),
    inbox: row.inbox === 1
  }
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

  return { id, name: clean, parentId: parent, icon, inbox: false }
}

/** Marks the Inbox if there is none yet: a root notebook already called that, or a new one. */
export function ensureInbox(db: Database.Database, now = Date.now()): void {
  db.transaction(() => {
    if (db.prepare(inboxSql).get()) {
      return
    }

    const existing = db.prepare(siblingByNameSql).get(INBOX_NAME, null, null) as
      { id: string } | undefined
    const { id } = existing ?? createNotebook(db, INBOX_NAME, now)
    db.prepare(markInboxSql).run(id)
  })()
}

/**
 * Creates the notebook, its child notebooks, each with an example note, the examples of its board
 * and the template's tags (reusing existing ones).
 */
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
    const examples = [
      ...template.notebooks.map(({ example }, i) => ({
        notebookId: children[i].id,
        status: 'none' as const,
        example
      })),
      ...(template.board ?? []).map((card) => ({ notebookId: root.id, ...card }))
    ]
    const notes = examples.map(({ notebookId, status, example }, i) => {
      // One millisecond apart: the list, newest first, keeps the order of the template
      const at = now - i
      const { id } = createNote(db, at, notebookId)
      updateNote(db, id, example, at)
      return setStatus(db, id, status, at)
    })
    return { notebooks: [root, ...children], tags, notes }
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
  if (row.inbox === 1) {
    throw new Error('No se puede mover el Inbox')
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

export function renameNotebook(
  db: Database.Database,
  id: string,
  name: string,
  now = Date.now()
): Notebook {
  const row = db.prepare(rowByIdSql).get(id) as NotebookRow | undefined
  if (!row) {
    throw new Error('Notebook no encontrado')
  }

  const clean = name.trim()
  if (!clean) {
    throw new Error('Falta el nombre')
  }
  if (db.prepare(siblingByNameSql).get(clean, row.parent_id, id)) {
    throw new Error('Ya existe ese notebook')
  }

  if (clean !== row.name) {
    db.prepare(renameSql).run(clean, now, id)
  }

  return toNotebook({ ...row, name: clean })
}

/** `name`, or `name (2)`, `name (3)`… if the parent already has one. */
function freeName(db: Database.Database, name: string, parentId: string | null): string {
  let free = name
  for (let n = 2; db.prepare(siblingByNameSql).get(free, parentId, null); n++) {
    free = `${name} (${n})`
  }
  return free
}

/**
 * Deletes only the notebook: its child notebooks and its notes (trashed ones too) go up to its
 * parent. A root notebook has no parent to take the notes, so `notesTo` says where they go.
 */
export function deleteNotebook(
  db: Database.Database,
  id: string,
  notesTo?: string,
  now = Date.now()
): DeleteNotebookResult {
  return db.transaction(() => {
    const row = db.prepare(rowByIdSql).get(id) as NotebookRow | undefined
    if (!row) {
      throw new Error('Notebook no encontrado')
    }

    // New notes always need a notebook
    if (row.inbox === 1) {
      throw new Error('No se puede borrar el Inbox')
    }

    const notebooks = listNotebooks(db)
    let target: string | null = null
    if (db.prepare(hasNotesSql).get(id)) {
      target = row.parent_id ?? notesTo ?? null
      if (!target || target === id || !notebooks.some((nb) => nb.id === target)) {
        throw new Error('Falta el notebook para las notas')
      }
      // Keeps updated_at: the notes didn't change, so they stay in the same order
      db.prepare(moveNotesSql).run(target, id)
    }

    // Deleted before its children go up, so one of them can take its name
    db.pragma('defer_foreign_keys = ON')
    const children = db.prepare(childrenSql).all(id) as NotebookRow[]
    db.prepare(deleteSql).run(id)
    for (const child of children) {
      const name = freeName(db, child.name, row.parent_id)
      db.prepare(liftSql).run(name, row.parent_id, now, child.id)
    }

    const left = listNotebooks(db)
    return { notebooks: left, notesTo: left.find((nb) => nb.id === target) ?? null }
  })()
}
