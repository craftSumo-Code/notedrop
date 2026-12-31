import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Database from 'better-sqlite3'
import type { Notebook } from '../../shared/types'
import { openDatabase } from './index'
import { notebookTemplates } from '../../shared/notebookTemplates'
import { listAgents } from './agents'
import {
  createNote,
  createNoteFromTemplate,
  emptyTrash,
  getNote,
  listNotes,
  listTrash,
  moveNote,
  restoreNote,
  setFavorite,
  setStatus,
  trashNote,
  updateNote
} from './notes'
import {
  createNotebook,
  createNotebookFromTemplate,
  deleteNotebook,
  listNotebooks,
  moveNotebook,
  renameNotebook
} from './notebooks'
import { createTag, deleteTag, listTags, renameTag, tagNote, untagNote } from './tags'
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

function notebookId(db: Database.Database, name: string): string {
  const found = listNotebooks(db).find((nb) => nb.name === name)
  if (!found) throw new Error(`Falta ${name}`)
  return found.id
}

function tagId(db: Database.Database, name: string): string {
  const found = listTags(db).find((t) => t.name === name)
  if (!found) throw new Error(`Falta ${name}`)
  return found.id
}

function noteId(db: Database.Database, title: string): string {
  const found = listNotes(db).find((n) => n.title === title)
  if (!found) throw new Error(`Falta ${title}`)
  return found.id
}

describe('base de datos', () => {
  let db: Database.Database

  beforeEach(() => {
    db = openDatabase(':memory:', NOW, true)
  })

  afterEach(() => {
    db.close()
  })

  it('crea las tablas', () => {
    const rows = db.prepare(tablesSql).all() as { name: string }[]
    const names = rows.map((row) => row.name)

    expect(names).toEqual(expect.arrayContaining(['notes', 'notebooks', 'tags', 'note_tags']))
  })

  it('carga los datos de ejemplo si se piden', () => {
    expect(listNotes(db).map((note) => note.title)).toEqual([
      'Setup de Electron con Vite',
      'Ideas para la búsqueda',
      'Checklist de deploy',
      'Lecturas pendientes'
    ])
    expect(count(db, 'notebooks')).toBe(5)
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

  it('sin notebook elegido crea una nota vacía en el Inbox', () => {
    const note = createNote(db, NOW + 1_000)
    const notes = listNotes(db)

    expect(note.title).toBe('')
    expect(note.body).toBe('')
    expect(note.notebook).toBe('Inbox')
    expect(note.favorite).toBe(false)
    expect(note.deletedAt).toBeNull()
    expect(note.createdAt).toBe(NOW + 1_000)
    expect(note.updatedAt).toBe(NOW + 1_000)
    expect(notes).toHaveLength(5)
    expect(notes[0].id).toBe(note.id)
  })

  it('no crea notas sin Inbox ni notebook elegido', () => {
    db.prepare('DELETE FROM notes').run()
    db.prepare('DELETE FROM notebooks').run()

    expect(() => createNote(db, NOW)).toThrow(/Falta el Inbox/)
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

  it('lista el Inbox primero y los demás en orden de creación', () => {
    expect(listNotebooks(db).map((nb) => nb.name)).toEqual([
      'Inbox',
      'Trabajo',
      'Proyectos',
      'Personal',
      'Ideas'
    ])
  })

  it('crea un notebook al final, sin espacios de más', () => {
    const notebook = createNotebook(db, '  Recetas  ', NOW + 1_000)
    const notebooks = listNotebooks(db)

    expect(notebook.name).toBe('Recetas')
    expect(typeof notebook.id).toBe('string')
    expect(notebook.id).not.toBe('')
    expect(notebooks).toHaveLength(6)
    expect(notebooks[notebooks.length - 1]).toEqual({
      id: notebook.id,
      name: 'Recetas',
      parentId: null,
      icon: null,
      inbox: false
    })
  })

  it('crea un notebook dentro de otro', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const child = createNotebook(db, 'Clientes', NOW + 1_000, trabajo)

    expect(child.parentId).toBe(trabajo)
    expect(listNotebooks(db).find((nb) => nb.id === child.id)?.parentId).toBe(trabajo)
    expect(listNotebooks(db).find((nb) => nb.id === trabajo)?.parentId).toBeNull()
  })

  it('no crea un notebook dentro de uno que no existe', () => {
    expect(() => createNotebook(db, 'Clientes', NOW, 'x')).toThrow(/Notebook padre no encontrado/)
    expect(listNotebooks(db)).toHaveLength(5)
  })

  it('no crea un notebook sin nombre', () => {
    expect(() => createNotebook(db, '   ', NOW)).toThrow(/Falta el nombre/)
    expect(listNotebooks(db)).toHaveLength(5)
  })

  it('no crea un notebook repetido', () => {
    expect(() => createNotebook(db, 'Trabajo', NOW)).toThrow(/Ya existe ese notebook/)
    expect(listNotebooks(db)).toHaveLength(5)
  })

  it('repite un nombre en otro padre, pero no entre hermanos', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const personal = notebookId(db, 'Personal')

    createNotebook(db, 'Bugs', NOW, trabajo)
    const other = createNotebook(db, 'Bugs', NOW, personal)

    expect(other.parentId).toBe(personal)
    expect(() => createNotebook(db, 'Bugs', NOW, trabajo)).toThrow(/Ya existe ese notebook/)
    expect(() => createNotebook(db, 'Trabajo', NOW, trabajo)).not.toThrow()
  })

  it('la base no deja dos notebooks raíz con el mismo nombre', () => {
    const insert = db.prepare(
      'INSERT INTO notebooks (id, name, parent_id, created_at, updated_at) VALUES (?, ?, NULL, 1, 1)'
    )
    expect(() => insert.run('x', 'Trabajo')).toThrow(/UNIQUE/)
  })

  it('no mueve un notebook donde ya hay uno con su nombre', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const ideas = notebookId(db, 'Ideas')
    createNotebook(db, 'Ideas', NOW, trabajo)

    expect(() => moveNotebook(db, ideas, trabajo)).toThrow(/Ya existe un notebook con ese nombre/)
    expect(listNotebooks(db).find((nb) => nb.id === ideas)?.parentId).toBeNull()
  })

  it('crea una nota desde una plantilla, en el Inbox y con la fecha del día', () => {
    const day = new Date(2026, 11, 26, 10).getTime()

    const note = createNoteFromTemplate(db, 'meeting', day)

    expect(note).toMatchObject({
      title: 'Reunión del 26 de diciembre',
      notebook: 'Inbox',
      createdAt: day,
      updatedAt: day
    })
    expect(note.body).toContain('**Fecha:** 26 de diciembre\n')
    expect(note.body).toContain('## Tareas\n\n- [ ] \n')
    expect(getNote(db, note.id)).toEqual(note)
  })

  it('una plantilla de nota que no existe no crea nada', () => {
    const before = count(db, 'notes')

    expect(() => createNoteFromTemplate(db, 'x', NOW)).toThrow(/Plantilla no encontrada/)
    expect(count(db, 'notes')).toBe(before)
  })

  it('crea un notebook desde la plantilla de desarrollo de producto', () => {
    const before = listTags(db).length
    const result = createNotebookFromTemplate(db, ' AIBR ', 'product-development', NOW + 1_000)
    const [root, ...children] = result.notebooks

    expect(root).toMatchObject({ name: 'AIBR', parentId: null, icon: 'cube' })
    expect(children.map((nb) => nb.name)).toEqual([
      'Features',
      'Bugs',
      'Performance',
      'Experiments',
      'Refactoring',
      'Testing',
      'Chores',
      'Release Notes',
      'Decisions'
    ])
    expect(children.every((nb) => nb.parentId === root.id)).toBe(true)
    expect(children.find((nb) => nb.name === 'Bugs')?.icon).toBe('bug')
    expect(listNotebooks(db)).toEqual(expect.arrayContaining(result.notebooks))
    expect(result.tags.map((t) => t.name)).toEqual([
      'Web',
      'Server',
      'Mobile',
      'Docs',
      'Security',
      'Important'
    ])
    expect(listTags(db)).toHaveLength(before + 6)
  })

  it.each(notebookTemplates)('la plantilla $name deja sus ejemplos', (template) => {
    const before = listNotes(db)

    const { notebooks, notes } = createNotebookFromTemplate(db, 'AIBR', template.id, NOW + 60_000)

    const cards = template.board ?? []
    expect(notes.map((n) => n.notebookId)).toEqual([
      ...notebooks.slice(1).map((nb) => nb.id),
      ...cards.map(() => notebooks[0].id)
    ])
    expect(notes.map((n) => n.status)).toEqual([
      ...template.notebooks.map(() => 'none'),
      ...cards.map((card) => card.status)
    ])
    for (const note of notes) {
      expect(note.title).toMatch(/^Ejemplo: /)
      expect(note.body).toContain('\n## ')
    }
    // Newest first, they keep the order of the template
    expect(listNotes(db)).toEqual([...notes, ...before])
  })

  it('la plantilla reutiliza las etiquetas que ya existen', () => {
    const web = createTag(db, 'Web', NOW)
    const before = listTags(db).length

    const result = createNotebookFromTemplate(db, 'AIBR', 'product-development', NOW)

    expect(result.tags[0]).toEqual(web)
    expect(listTags(db)).toHaveLength(before + 5)
  })

  it('la plantilla se puede usar en dos productos', () => {
    createNotebookFromTemplate(db, 'AIBR', 'product-development', NOW)
    createNotebookFromTemplate(db, 'Slik', 'product-development', NOW)

    expect(listNotebooks(db).filter((nb) => nb.name === 'Bugs')).toHaveLength(2)
  })

  it('si falla la plantilla no deja nada a medias', () => {
    const notebooks = listNotebooks(db).length
    const tags = listTags(db).length
    const notes = count(db, 'notes')

    expect(() => createNotebookFromTemplate(db, 'Trabajo', 'product-development', NOW)).toThrow(
      /Ya existe ese notebook/
    )
    expect(() => createNotebookFromTemplate(db, 'AIBR', 'x', NOW)).toThrow(
      /Plantilla no encontrada/
    )
    expect(listNotebooks(db)).toHaveLength(notebooks)
    expect(listTags(db)).toHaveLength(tags)
    expect(count(db, 'notes')).toBe(notes)
  })

  it('mueve un notebook dentro de otro y lo vuelve a la raíz', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const ideas = notebookId(db, 'Ideas')

    expect(moveNotebook(db, ideas, trabajo, NOW + 1_000)).toEqual({
      id: ideas,
      name: 'Ideas',
      parentId: trabajo,
      icon: null,
      inbox: false
    })
    expect(listNotebooks(db).find((nb) => nb.id === ideas)?.parentId).toBe(trabajo)

    moveNotebook(db, ideas, null, NOW + 2_000)
    expect(listNotebooks(db).find((nb) => nb.id === ideas)?.parentId).toBeNull()
  })

  it('mueve un notebook con sus hijos', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const personal = notebookId(db, 'Personal')
    const clientes = createNotebook(db, 'Clientes', NOW, trabajo)

    moveNotebook(db, trabajo, personal, NOW + 1_000)

    expect(listNotebooks(db).find((nb) => nb.id === trabajo)?.parentId).toBe(personal)
    expect(listNotebooks(db).find((nb) => nb.id === clientes.id)?.parentId).toBe(trabajo)
  })

  it('no mueve un notebook dentro de sí mismo ni de un hijo', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const clientes = createNotebook(db, 'Clientes', NOW, trabajo)
    const nietos = createNotebook(db, 'Nietos', NOW, clientes.id)

    expect(() => moveNotebook(db, trabajo, trabajo)).toThrow(/dentro de sí mismo/)
    expect(() => moveNotebook(db, trabajo, nietos.id)).toThrow(/dentro de sí mismo/)
    expect(listNotebooks(db).find((nb) => nb.id === trabajo)?.parentId).toBeNull()
  })

  it('no mueve un notebook que no existe ni a un padre que no existe', () => {
    const trabajo = notebookId(db, 'Trabajo')

    expect(() => moveNotebook(db, 'x', null)).toThrow(/Notebook no encontrado/)
    expect(() => moveNotebook(db, trabajo, 'x')).toThrow(/Notebook padre no encontrado/)
  })

  it('renombra un notebook, sin espacios de más, y sus notas lo muestran', () => {
    const trabajo = notebookId(db, 'Trabajo')

    expect(renameNotebook(db, trabajo, '  Oficina  ')).toEqual({
      id: trabajo,
      name: 'Oficina',
      parentId: null,
      icon: null,
      inbox: false
    })
    expect(listNotebooks(db).find((nb) => nb.id === trabajo)?.name).toBe('Oficina')
    expect(getNote(db, noteId(db, 'Checklist de deploy'))?.notebook).toBe('Oficina')
  })

  it('no renombra con un nombre vacío, repetido entre hermanos o un notebook que no existe', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const child = createNotebook(db, 'Clientes', NOW, trabajo)

    expect(() => renameNotebook(db, trabajo, '  ')).toThrow(/Falta el nombre/)
    expect(() => renameNotebook(db, trabajo, 'Ideas')).toThrow(/Ya existe ese notebook/)
    expect(() => renameNotebook(db, 'x', 'Nuevo')).toThrow(/Notebook no encontrado/)
    expect(renameNotebook(db, trabajo, 'Trabajo').name).toBe('Trabajo')
    expect(renameNotebook(db, child.id, 'Ideas').name).toBe('Ideas')
  })

  it('borrar un notebook hijo sube sus notas y sus notebooks al padre', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const clientes = createNotebook(db, 'Clientes', NOW, trabajo)
    const acme = createNotebook(db, 'Acme', NOW, clientes.id)
    const note = createNote(db, NOW, clientes.id)
    const trashed = createNote(db, NOW, clientes.id)
    const inAcme = createNote(db, NOW, acme.id)
    trashNote(db, trashed.id, NOW + 1_000)

    const result = deleteNotebook(db, clientes.id, undefined, NOW + 60_000)

    expect(result.notesTo?.id).toBe(trabajo)
    expect(result.notebooks).toEqual(listNotebooks(db))
    expect(result.notebooks.some((nb) => nb.id === clientes.id)).toBe(false)
    expect(result.notebooks.find((nb) => nb.id === acme.id)?.parentId).toBe(trabajo)
    expect(getNote(db, note.id)).toEqual({ ...note, notebookId: trabajo, notebook: 'Trabajo' })
    expect(getNote(db, trashed.id)).toMatchObject({
      notebookId: trabajo,
      deletedAt: NOW + 1_000
    })
    expect(getNote(db, inAcme.id)?.notebookId).toBe(acme.id)
  })

  it('borrar un notebook raíz manda sus notas al elegido y sus notebooks a la raíz', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const personal = notebookId(db, 'Personal')
    const clientes = createNotebook(db, 'Clientes', NOW, trabajo)
    const total = listNotes(db).length

    const result = deleteNotebook(db, trabajo, personal)

    expect(result.notesTo?.id).toBe(personal)
    expect(result.notebooks.find((nb) => nb.id === clientes.id)?.parentId).toBeNull()
    expect(getNote(db, noteId(db, 'Checklist de deploy'))?.notebookId).toBe(personal)
    expect(listNotes(db)).toHaveLength(total)
  })

  it('un notebook raíz con notas no se borra sin un destino válido', () => {
    const trabajo = notebookId(db, 'Trabajo')

    for (const target of [undefined, trabajo, 'x']) {
      expect(() => deleteNotebook(db, trabajo, target)).toThrow(/Falta el notebook para las notas/)
    }
    expect(() => deleteNotebook(db, 'x')).toThrow(/Notebook no encontrado/)
    expect(listNotebooks(db)).toHaveLength(5)
  })

  it('un notebook raíz vacío se borra sin destino', () => {
    const vacio = createNotebook(db, 'Vacío', NOW)

    expect(deleteNotebook(db, vacio.id).notesTo).toBeNull()
    expect(listNotebooks(db)).toHaveLength(5)
  })

  it('al subir, un hijo con nombre repetido se numera y puede tomar el del borrado', () => {
    const trabajo = notebookId(db, 'Trabajo')
    const ideas = createNotebook(db, 'Ideas', NOW, trabajo)
    const same = createNotebook(db, 'Trabajo', NOW, trabajo)

    const { notebooks } = deleteNotebook(db, trabajo, ideas.id)

    expect(notebooks.find((nb) => nb.id === ideas.id)?.name).toBe('Ideas (2)')
    expect(notebooks.find((nb) => nb.id === same.id)?.name).toBe('Trabajo')
    expect(db.pragma('foreign_key_check')).toEqual([])
  })

  it('no borra el Inbox, aunque se elija un destino para sus notas', () => {
    const inbox = notebookId(db, 'Inbox')
    const note = createNote(db, NOW)

    expect(() => deleteNotebook(db, inbox)).toThrow(/No se puede borrar el Inbox/)
    expect(() => deleteNotebook(db, inbox, notebookId(db, 'Trabajo'))).toThrow(
      /No se puede borrar el Inbox/
    )
    expect(getNote(db, note.id)?.notebookId).toBe(inbox)
  })

  it('se pueden borrar todos los notebooks menos el Inbox', () => {
    const [inbox, ...others] = listNotebooks(db)
    for (const nb of others) deleteNotebook(db, nb.id, inbox.id)

    expect(listNotebooks(db)).toEqual([inbox])
    expect(listNotes(db)).toHaveLength(4)
  })

  it('no mueve el Inbox, pero deja mover otros notebooks adentro', () => {
    const inbox = notebookId(db, 'Inbox')
    const ideas = notebookId(db, 'Ideas')

    expect(() => moveNotebook(db, inbox, ideas)).toThrow(/No se puede mover el Inbox/)
    expect(listNotebooks(db)[0]).toMatchObject({ id: inbox, parentId: null })
    expect(moveNotebook(db, ideas, inbox).parentId).toBe(inbox)
  })

  it('el Inbox renombrado sigue siendo el Inbox', () => {
    const inbox = notebookId(db, 'Inbox')

    expect(renameNotebook(db, inbox, 'Entrada')).toMatchObject({ name: 'Entrada', inbox: true })
    const other = createNotebook(db, 'Inbox', NOW)

    expect(other.inbox).toBe(false)
    expect(createNote(db, NOW).notebookId).toBe(inbox)
    expect(listNotebooks(db)[0].id).toBe(inbox)
    expect(() => deleteNotebook(db, inbox)).toThrow(/No se puede borrar el Inbox/)
  })

  it('la base no deja marcar dos Inbox', () => {
    const mark = db.prepare('UPDATE notebooks SET inbox = 1 WHERE id = ?')

    expect(() => mark.run(notebookId(db, 'Trabajo'))).toThrow(/UNIQUE/)
  })

  it('crea una nota en el notebook elegido', () => {
    const ideas = notebookId(db, 'Ideas')
    const note = createNote(db, NOW + 1_000, ideas)

    expect(note.notebookId).toBe(ideas)
    expect(note.notebook).toBe('Ideas')
    expect(listNotes(db)[0].id).toBe(note.id)
  })

  it('no crea una nota en un notebook que no existe', () => {
    expect(() => createNote(db, NOW, 'x')).toThrow(/Notebook no encontrado/)
    expect(listNotes(db)).toHaveLength(4)
  })

  it('mueve una nota a otro notebook', () => {
    const checklist = listNotes(db).find((n) => n.title === 'Checklist de deploy')
    if (!checklist) throw new Error('Falta Checklist de deploy')
    const personal = notebookId(db, 'Personal')
    const moved = moveNote(db, checklist.id, personal, NOW + 60_000)
    const [first] = listNotes(db)

    expect(moved.notebookId).toBe(personal)
    expect(moved.notebook).toBe('Personal')
    expect(moved.updatedAt).toBe(NOW + 60_000)
    expect(moved.title).toBe('Checklist de deploy')
    expect(moved.body).toBe(checklist.body)
    expect(moved.createdAt).toBe(NOW - 24 * 3_600_000)
    expect(first.id).toBe(checklist.id)
    expect(first.notebook).toBe('Personal')
  })

  it('no mueve a un notebook que no existe', () => {
    const checklist = listNotes(db).find((n) => n.title === 'Checklist de deploy')
    if (!checklist) throw new Error('Falta Checklist de deploy')

    expect(() => moveNote(db, checklist.id, 'x', NOW)).toThrow(/Notebook no encontrado/)
    expect(getNote(db, checklist.id)?.notebook).toBe('Trabajo')
  })

  it('no mueve una nota que no existe', () => {
    const personal = notebookId(db, 'Personal')

    expect(() => moveNote(db, 'x', personal, NOW)).toThrow(/Nota no encontrada/)
  })

  it('lista las etiquetas en orden de creación', () => {
    const names = listTags(db).map((t) => t.name)

    expect(names).toEqual(['electron', 'laravel', 'ideas', 'todo'])
  })

  it('crea una etiqueta al final, sin espacios de más', () => {
    const tag = createTag(db, '  urgente  ', NOW + 1_000)
    const tags = listTags(db)

    expect(tag.name).toBe('urgente')
    expect(tag.id).not.toBe('')
    expect(tags).toHaveLength(5)
    expect(tags[tags.length - 1]).toEqual({ id: tag.id, name: 'urgente' })
  })

  it('no crea una etiqueta sin nombre', () => {
    expect(() => createTag(db, '   ', NOW)).toThrow(/Falta el nombre/)
    expect(listTags(db)).toHaveLength(4)
  })

  it('no crea una etiqueta repetida, pero distingue mayúsculas', () => {
    expect(() => createTag(db, 'todo', NOW)).toThrow(/Ya existe esa etiqueta/)
    expect(listTags(db)).toHaveLength(4)
    expect(createTag(db, 'Todo', NOW).name).toBe('Todo')
    expect(listTags(db)).toHaveLength(5)
  })

  it('renombra una etiqueta y sus notas la muestran', () => {
    const id = noteId(db, 'Checklist de deploy')
    const todo = tagId(db, 'todo')
    tagNote(db, id, todo, NOW)

    expect(renameTag(db, todo, '  pendiente ')).toEqual({ id: todo, name: 'pendiente' })
    expect(getNote(db, id)?.tags).toEqual([{ id: todo, name: 'pendiente' }])
  })

  it('no renombra una etiqueta con un nombre vacío, repetido o si no existe', () => {
    const todo = tagId(db, 'todo')

    expect(() => renameTag(db, todo, '  ')).toThrow(/Falta el nombre/)
    expect(() => renameTag(db, todo, 'ideas')).toThrow(/Ya existe esa etiqueta/)
    expect(() => renameTag(db, 'x', 'nueva')).toThrow(/Etiqueta no encontrada/)
    expect(renameTag(db, todo, 'todo').name).toBe('todo')
  })

  it('borra una etiqueta sin borrar ni cambiar la fecha de sus notas', () => {
    const id = noteId(db, 'Checklist de deploy')
    const todo = tagId(db, 'todo')
    tagNote(db, id, todo, NOW)
    tagNote(db, id, tagId(db, 'ideas'), NOW)

    deleteTag(db, todo)

    expect(listTags(db).map((t) => t.name)).toEqual(['electron', 'laravel', 'ideas'])
    expect(getNote(db, id)?.tags.map((t) => t.name)).toEqual(['ideas'])
    expect(getNote(db, id)?.updatedAt).toBe(NOW)
    expect(listNotes(db)).toHaveLength(4)
    expect(() => deleteTag(db, todo)).toThrow(/Etiqueta no encontrada/)
  })

  it('las notas de ejemplo no tienen etiquetas', () => {
    expect(listNotes(db).map((n) => n.tags)).toEqual([[], [], [], []])
  })

  it('agrega una etiqueta a una nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    const todo = tagId(db, 'todo')
    const tagged = tagNote(db, id, todo, NOW + 60_000)
    const [first] = listNotes(db)

    expect(tagged.tags).toEqual([{ id: todo, name: 'todo' }])
    expect(tagged.updatedAt).toBe(NOW + 60_000)
    expect(tagged.title).toBe('Checklist de deploy')
    expect(first.id).toBe(id)
    expect(first.tags).toEqual([{ id: todo, name: 'todo' }])
    expect(getNote(db, id)?.tags).toEqual([{ id: todo, name: 'todo' }])
  })

  it('ordena las etiquetas de la nota por creación', () => {
    const id = noteId(db, 'Checklist de deploy')
    tagNote(db, id, tagId(db, 'todo'), NOW + 60_000)
    const tagged = tagNote(db, id, tagId(db, 'electron'), NOW + 120_000)

    expect(tagged.tags.map((t) => t.name)).toEqual(['electron', 'todo'])
  })

  it('agregar una etiqueta que ya tiene no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    const todo = tagId(db, 'todo')
    tagNote(db, id, todo, NOW + 60_000)
    const again = tagNote(db, id, todo, NOW + 120_000)

    expect(again.tags).toHaveLength(1)
    expect(again.updatedAt).toBe(NOW + 60_000)
  })

  it('no agrega una etiqueta que no existe', () => {
    const id = noteId(db, 'Checklist de deploy')

    expect(() => tagNote(db, id, 'x', NOW)).toThrow(/Etiqueta no encontrada/)
    expect(getNote(db, id)?.tags).toEqual([])
    expect(getNote(db, id)?.updatedAt).toBe(NOW - 24 * 3_600_000)
  })

  it('no agrega etiquetas a una nota que no existe', () => {
    expect(() => tagNote(db, 'x', tagId(db, 'todo'), NOW)).toThrow(/Nota no encontrada/)
  })

  it('quita una etiqueta de una nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    tagNote(db, id, tagId(db, 'todo'), NOW + 60_000)
    tagNote(db, id, tagId(db, 'electron'), NOW + 60_000)
    const untagged = untagNote(db, id, tagId(db, 'todo'), NOW + 120_000)

    expect(untagged.tags.map((t) => t.name)).toEqual(['electron'])
    expect(untagged.updatedAt).toBe(NOW + 120_000)
    expect(listNotes(db)[0].tags.map((t) => t.name)).toEqual(['electron'])
  })

  it('quitar una etiqueta que no tiene no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    const same = untagNote(db, id, tagId(db, 'todo'), NOW + 60_000)

    expect(same.tags).toEqual([])
    expect(same.updatedAt).toBe(NOW - 24 * 3_600_000)
  })

  it('no quita etiquetas de una nota que no existe', () => {
    expect(() => untagNote(db, 'x', tagId(db, 'todo'), NOW)).toThrow(/Nota no encontrada/)
  })

  it('marca una nota como favorita', () => {
    const id = noteId(db, 'Checklist de deploy')
    const marked = setFavorite(db, id, true, NOW + 60_000)
    const [first] = listNotes(db)

    expect(marked.favorite).toBe(true)
    expect(marked.updatedAt).toBe(NOW + 60_000)
    expect(first.id).toBe(id)
    expect(first.favorite).toBe(true)
  })

  it('desmarca una favorita', () => {
    const id = noteId(db, 'Checklist de deploy')
    setFavorite(db, id, true, NOW + 60_000)
    const unmarked = setFavorite(db, id, false, NOW + 120_000)

    expect(unmarked.favorite).toBe(false)
    expect(unmarked.updatedAt).toBe(NOW + 120_000)
    expect(getNote(db, id)?.favorite).toBe(false)
  })

  it('marcar como favorita una que ya lo es no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    setFavorite(db, id, true, NOW + 60_000)
    const again = setFavorite(db, id, true, NOW + 120_000)

    expect(again.favorite).toBe(true)
    expect(again.updatedAt).toBe(NOW + 60_000)
  })

  it('no marca una nota que no existe', () => {
    expect(() => setFavorite(db, 'x', true, NOW)).toThrow(/Nota no encontrada/)
  })

  it('las notas empiezan sin estado', () => {
    expect(listNotes(db).every((n) => n.status === 'none')).toBe(true)
  })

  it('cambia el estado de una nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    const changed = setStatus(db, id, 'active', NOW + 60_000)

    expect(changed.status).toBe('active')
    expect(changed.updatedAt).toBe(NOW + 60_000)
    expect(getNote(db, id)?.status).toBe('active')
  })

  it('poner el mismo estado no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    setStatus(db, id, 'completed', NOW + 60_000)
    const again = setStatus(db, id, 'completed', NOW + 120_000)

    expect(again.updatedAt).toBe(NOW + 60_000)
  })

  it('rechaza un estado que no existe o una nota que no existe', () => {
    const id = noteId(db, 'Checklist de deploy')
    // @ts-expect-error estado inválido a propósito
    expect(() => setStatus(db, id, 'urgente', NOW)).toThrow(/Estado no válido/)
    expect(() => setStatus(db, 'x', 'active', NOW)).toThrow(/Nota no encontrada/)
  })

  it('la papelera empieza vacía', () => {
    expect(listTrash(db)).toEqual([])
  })

  it('mueve una nota a la papelera', () => {
    const id = noteId(db, 'Checklist de deploy')
    const trashed = trashNote(db, id, NOW + 60_000)
    const notes = listNotes(db)
    const trash = listTrash(db)

    expect(trashed.deletedAt).toBe(NOW + 60_000)
    expect(trashed.updatedAt).toBe(NOW + 60_000)
    expect(notes).toHaveLength(3)
    expect(notes.map((n) => n.id)).not.toContain(id)
    expect(trash.map((n) => n.id)).toEqual([id])
    expect(trash[0].deletedAt).toBe(NOW + 60_000)
  })

  it('lista la papelera de la más reciente a la más vieja, con etiquetas', () => {
    const checklist = noteId(db, 'Checklist de deploy')
    const lecturas = noteId(db, 'Lecturas pendientes')
    const todo = tagId(db, 'todo')
    tagNote(db, checklist, todo, NOW + 30_000)
    trashNote(db, checklist, NOW + 60_000)
    trashNote(db, lecturas, NOW + 120_000)
    const trash = listTrash(db)

    expect(trash.map((n) => n.title)).toEqual(['Lecturas pendientes', 'Checklist de deploy'])
    expect(trash[1].tags).toEqual([{ id: todo, name: 'todo' }])
  })

  it('mandar a la papelera una nota que ya está no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    trashNote(db, id, NOW + 60_000)
    const again = trashNote(db, id, NOW + 120_000)

    expect(again.deletedAt).toBe(NOW + 60_000)
    expect(again.updatedAt).toBe(NOW + 60_000)
  })

  it('no manda a la papelera una nota que no existe', () => {
    expect(() => trashNote(db, 'x', NOW)).toThrow(/Nota no encontrada/)
  })

  it('restaura una nota de la papelera', () => {
    const id = noteId(db, 'Checklist de deploy')
    trashNote(db, id, NOW + 60_000)
    const restored = restoreNote(db, id, NOW + 120_000)
    const notes = listNotes(db)

    expect(restored.deletedAt).toBeNull()
    expect(restored.updatedAt).toBe(NOW + 120_000)
    expect(notes).toHaveLength(4)
    expect(notes[0].id).toBe(id)
    expect(listTrash(db)).toEqual([])
  })

  it('restaurar una nota que no está en la papelera no cambia la nota', () => {
    const id = noteId(db, 'Checklist de deploy')
    const same = restoreNote(db, id, NOW + 60_000)

    expect(same.deletedAt).toBeNull()
    expect(same.updatedAt).toBe(NOW - 24 * 3_600_000)
  })

  it('no restaura una nota que no existe', () => {
    expect(() => restoreNote(db, 'x', NOW)).toThrow(/Nota no encontrada/)
  })

  it('vacía la papelera y borra las etiquetas de esas notas', () => {
    const id = noteId(db, 'Checklist de deploy')
    tagNote(db, id, tagId(db, 'todo'), NOW + 30_000)
    trashNote(db, id, NOW + 60_000)
    const removed = emptyTrash(db)

    expect(removed).toBe(1)
    expect(listTrash(db)).toEqual([])
    expect(getNote(db, id)).toBeUndefined()
    expect(listNotes(db)).toHaveLength(3)
    expect(count(db, 'note_tags')).toBe(0)
    expect(count(db, 'tags')).toBe(4)
  })

  it('vaciar la papelera no borra las demás notas', () => {
    expect(emptyTrash(db)).toBe(0)
    expect(listNotes(db)).toHaveLength(4)
  })
})

describe('migración de notebooks', () => {
  it('agrega parent_id a una base creada antes de los notebooks anidados', () => {
    const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    const path = join(dir, 'old.db')
    try {
      const old = new Database(path)
      old.exec(`
        CREATE TABLE notebooks (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('nb1', 'Viejo', 1, 1);
      `)
      old.close()

      const db = openDatabase(path, NOW)
      const child = createNotebook(db, 'Hijo', NOW, 'nb1')
      const notebooks = listNotebooks(db)
      db.close()

      expect(notebooks).toEqual([
        { id: expect.any(String), name: 'Inbox', parentId: null, icon: null, inbox: true },
        { id: 'nb1', name: 'Viejo', parentId: null, icon: null, inbox: false },
        { id: child.id, name: 'Hijo', parentId: 'nb1', icon: null, inbox: false }
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('primera apertura', () => {
  let dir: string
  let path: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'new.db')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('una base nueva no trae notas ni etiquetas, solo el Inbox y los agentes', () => {
    const db = openDatabase(path, NOW)
    const notebooks = listNotebooks(db)
    const agents = listAgents(db)

    expect(count(db, 'notes')).toBe(0)
    expect(count(db, 'tags')).toBe(0)
    expect(notebooks.map((nb) => [nb.name, nb.inbox])).toEqual([['Inbox', true]])
    expect(agents).toHaveLength(5)
    db.close()
  })

  it('al actualizar se conserva todo lo que ya había', () => {
    const old = openDatabase(path, NOW, true)
    createNote(old, NOW)
    const before = [listNotes(old), listNotebooks(old), listTags(old)]
    old.close()

    const db = openDatabase(path, NOW + 1_000)
    const after = [listNotes(db), listNotebooks(db), listTags(db)]
    db.close()

    expect(after).toEqual(before)
  })
})

describe('migración del Inbox', () => {
  let dir: string
  let path: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'old.db')
    const old = new Database(path)
    old.exec(`
      CREATE TABLE notebooks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parent_id TEXT REFERENCES notebooks(id),
        icon TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('a', 'Trabajo', 1, 1);
    `)
    old.close()
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  function addOld(id: string, name: string, parentId: string | null): void {
    const old = new Database(path)
    old
      .prepare(
        `INSERT INTO notebooks (id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, 2, 2)`
      )
      .run(id, name, parentId)
    old.close()
  }

  function open(): { notebooks: Notebook[]; newNoteIn: string } {
    const db = openDatabase(path, NOW)
    try {
      return { notebooks: listNotebooks(db), newNoteIn: createNote(db, NOW).notebookId }
    } finally {
      db.close()
    }
  }

  it('crea el Inbox en una base que ya tenía notebooks', () => {
    const { notebooks, newNoteIn } = open()

    expect(notebooks.map((nb) => [nb.name, nb.inbox])).toEqual([
      ['Inbox', true],
      ['Trabajo', false]
    ])
    expect(newNoteIn).toBe(notebooks[0].id)
  })

  it('usa el notebook raíz que ya se llamaba Inbox', () => {
    addOld('viejo', 'Inbox', null)
    const { notebooks, newNoteIn } = open()

    expect(notebooks.map((nb) => nb.id)).toEqual(['viejo', 'a'])
    expect(notebooks[0].inbox).toBe(true)
    expect(newNoteIn).toBe('viejo')
  })

  it('no usa un Inbox que está dentro de otro notebook', () => {
    addOld('hijo', 'Inbox', 'a')
    const { notebooks } = open()

    expect(notebooks).toHaveLength(3)
    expect(notebooks[0]).toMatchObject({ name: 'Inbox', parentId: null, inbox: true })
    expect(notebooks.find((nb) => nb.id === 'hijo')?.inbox).toBe(false)
  })

  it('no crea otro al volver a abrir, aunque se haya renombrado', () => {
    const [{ id }] = open().notebooks
    const db = openDatabase(path, NOW)
    renameNotebook(db, id, 'Entrada')
    db.close()

    expect(open().notebooks.map((nb) => nb.name)).toEqual(['Entrada', 'Trabajo'])
  })
})

describe('migración de nombres de notebooks', () => {
  it('pasa de nombres únicos globales a únicos por padre sin perder notas', () => {
    const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    const path = join(dir, 'old.db')
    try {
      const old = new Database(path)
      old.exec(`
        CREATE TABLE notebooks (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          parent_id TEXT REFERENCES notebooks(id),
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE notes (
          id TEXT PRIMARY KEY,
          notebook_id TEXT NOT NULL REFERENCES notebooks(id),
          title TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL DEFAULT '',
          favorite INTEGER NOT NULL DEFAULT 0,
          deleted_at INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('a', 'AIBR', 1, 1);
        INSERT INTO notebooks (id, name, parent_id, created_at, updated_at)
          VALUES ('b', 'Bugs', 'a', 2, 2);
        INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('s', 'Slik', 3, 3);
        INSERT INTO notes (id, notebook_id, title, created_at, updated_at)
          VALUES ('n1', 'b', 'Vieja', 1, 1);
      `)
      old.close()

      const db = openDatabase(path, NOW)
      const bugs = createNotebook(db, 'Bugs', NOW, 's')
      const notebooks = listNotebooks(db)
      const note = getNote(db, 'n1')
      db.close()

      expect(notebooks).toEqual([
        { id: expect.any(String), name: 'Inbox', parentId: null, icon: null, inbox: true },
        { id: 'a', name: 'AIBR', parentId: null, icon: null, inbox: false },
        { id: 'b', name: 'Bugs', parentId: 'a', icon: null, inbox: false },
        { id: 's', name: 'Slik', parentId: null, icon: null, inbox: false },
        { id: bugs.id, name: 'Bugs', parentId: 's', icon: null, inbox: false }
      ])
      expect(note?.notebook).toBe('Bugs')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('migración de estados', () => {
  it('agrega status a una base creada antes de los estados', () => {
    const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    const path = join(dir, 'old.db')
    try {
      const old = new Database(path)
      old.exec(`
        CREATE TABLE notebooks (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          parent_id TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE notes (
          id TEXT PRIMARY KEY,
          notebook_id TEXT NOT NULL REFERENCES notebooks(id),
          title TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL DEFAULT '',
          favorite INTEGER NOT NULL DEFAULT 0,
          deleted_at INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('nb1', 'Viejo', 1, 1);
        INSERT INTO notes (id, notebook_id, title, created_at, updated_at)
          VALUES ('n1', 'nb1', 'Vieja', 1, 1);
      `)
      old.close()

      const db = openDatabase(path, NOW)
      expect(getNote(db, 'n1')?.status).toBe('none')
      expect(setStatus(db, 'n1', 'onHold', NOW).status).toBe('onHold')
      db.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('agentes', () => {
  const samples = [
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
    { name: 'Organizador', instructions: 'Pasá el texto a una checklist.' },
    { name: 'Redactor', instructions: 'Redactá un texto completo a partir de una idea.' }
  ]

  let dir: string
  let path: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'agents.db')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  function createDatabaseWithoutAgents(): void {
    const old = new Database(path)
    old.exec(`
      CREATE TABLE notebooks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parent_id TEXT REFERENCES notebooks(id),
        icon TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE notes (
        id TEXT PRIMARY KEY,
        notebook_id TEXT NOT NULL REFERENCES notebooks(id),
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        favorite INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'none',
        deleted_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO notebooks (id, name, created_at, updated_at) VALUES ('nb1', 'Viejo', 1, 1);
      INSERT INTO notes (id, notebook_id, title, created_at, updated_at)
        VALUES ('n1', 'nb1', 'Vieja', 1, 1);
    `)
    old.close()
  }

  it('una base nueva trae los de ejemplo', () => {
    const db = openDatabase(path, NOW)
    const agents = listAgents(db)
    db.close()

    expect(agents).toEqual(
      samples.map((sample) => ({
        ...sample,
        id: expect.any(String),
        createdAt: NOW,
        updatedAt: NOW
      }))
    )
    expect(new Set(agents.map((agent) => agent.id)).size).toBe(samples.length)
  })

  it('una base que no tenía agentes los recibe al abrir, sin perder sus notas', () => {
    createDatabaseWithoutAgents()

    const db = openDatabase(path, NOW)
    const agents = listAgents(db)
    const titles = listNotes(db).map((note) => note.title)
    db.close()

    expect(agents.map((agent) => agent.name)).toEqual(samples.map((sample) => sample.name))
    expect(titles).toEqual(['Vieja'])
  })

  it('al reabrir la app no se repiten', () => {
    const first = openDatabase(path, NOW)
    const created = listAgents(first)
    first.close()

    const db = openDatabase(path, NOW + 1_000)
    const agents = listAgents(db)
    db.close()

    expect(agents).toEqual(created)
  })

  it('una base con los primeros cuatro recibe solo el Redactor', () => {
    const first = openDatabase(path, NOW)
    first.prepare("DELETE FROM agents WHERE name IN ('Redactor', 'Ideas')").run()
    first.pragma('user_version = 1')
    first.close()

    const db = openDatabase(path, NOW + 1_000)
    const agents = listAgents(db)
    db.close()

    expect(agents.map((agent) => agent.name)).toEqual([
      'Resumidor',
      'Corrector',
      'Organizador',
      'Redactor'
    ])
  })

  it('los agentes borrados no vuelven a aparecer', () => {
    const first = openDatabase(path, NOW)
    first.prepare('DELETE FROM agents').run()
    first.close()

    const db = openDatabase(path, NOW + 1_000)
    const agents = listAgents(db)
    db.close()

    expect(agents).toEqual([])
  })

  it('una apertura interrumpida no deja nada a medias y la siguiente los crea', () => {
    createDatabaseWithoutAgents()
    const pragma = Database.prototype.pragma
    const interrupted = vi.spyOn(Database.prototype, 'pragma').mockImplementation(function (
      this: Database.Database,
      source,
      options
    ) {
      if (source.startsWith('user_version =')) {
        throw new Error('Apertura interrumpida')
      }
      return pragma.call(this, source, options)
    })

    try {
      expect(() => openDatabase(path, NOW)).toThrow(/Apertura interrumpida/)
    } finally {
      interrupted.mockRestore()
    }

    const half = new Database(path)
    const tables = half.prepare(tablesSql).all() as { name: string }[]
    half.close()
    expect(tables.map((table) => table.name)).not.toContain('agents')

    const db = openDatabase(path, NOW)
    const agents = listAgents(db)
    db.close()

    expect(agents).toHaveLength(samples.length)
  })
})
