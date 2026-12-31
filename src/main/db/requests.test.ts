import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { WRITE_PROMPT, WRITER } from '../../shared/writer'
import { openDatabase } from './index'
import { listAgents } from './agents'
import type { AgentRequest } from '../../shared/types'
import { emptyTrash, getNote, listNotes, restoreNote, trashNote, updateNote } from './notes'
import {
  acceptRequest,
  createRequest,
  discardRequest,
  finishRequest,
  listRequests,
  removeRequest,
  returnToDraft,
  saveRequests,
  sendDrafts,
  stopRequests,
  updateRequest
} from './requests'

const NOW = 1_800_000_000_000

function noteId(db: Database.Database, title: string): string {
  const found = listNotes(db).find((n) => n.title === title)
  if (!found) throw new Error(`Falta ${title}`)
  return found.id
}

function agentId(db: Database.Database, name: string): string {
  const found = listAgents(db).find((agent) => agent.name === name)
  if (!found) throw new Error(`Falta ${name}`)
  return found.id
}

describe('pedidos', () => {
  let db: Database.Database
  let note: string

  beforeEach(() => {
    db = openDatabase(':memory:', NOW, true)
    note = noteId(db, 'Checklist de deploy')
  })

  afterEach(() => {
    db.close()
  })

  it('empieza sin pedidos', () => {
    expect(listRequests(db)).toEqual([])
  })

  it('crea un borrador con su agente', () => {
    const request = createRequest(db, note, 3, '  Un párrafo\ncon dos líneas', ' Resumí esto ', NOW)

    expect(request).toEqual({
      id: expect.any(String),
      noteId: note,
      agentId: agentId(db, 'Resumidor'),
      agentName: 'Resumidor',
      prompt: 'Resumí esto',
      line: 3,
      original: '  Un párrafo\ncon dos líneas',
      result: null,
      error: null,
      status: 'draft',
      startedAt: null,
      durationMs: null,
      finishedAt: null,
      createdAt: NOW,
      updatedAt: NOW
    })
    expect(listRequests(db)).toEqual([request])
  })

  it.each([
    ['Resumí esto', 'Resumidor'],
    ['Corregí la ortografía', 'Corrector'],
    ['Proponé tres criterios', 'Ideas'],
    ['Pasalo a una checklist', 'Organizador'],
    [WRITE_PROMPT, WRITER]
  ])('"%s" queda a nombre de %s', (prompt, name) => {
    const request = createRequest(db, note, 1, 'Texto', prompt)

    expect(request.agentName).toBe(name)
    expect(request.agentId).toBe(agentId(db, name))
  })

  it.each([
    ['Revisá la ortografía y la redacción', 'Corrector'],
    ['Traducilo completo', 'General'],
    ['Redactá esto mejor', 'General']
  ])('el Redactor no se queda con lo que se pide sobre un párrafo: "%s"', (prompt, name) => {
    expect(createRequest(db, note, 1, 'Texto', prompt).agentName).toBe(name)
  })

  it('el Redactor sigue a cargo si se cambia su pedido', () => {
    const { id } = createRequest(db, note, 1, 'Un cuento', WRITE_PROMPT)
    expect(updateRequest(db, id, 'Resumí en diez renglones').agentName).toBe(WRITER)
  })

  it('sin coincidencia queda a nombre de General', () => {
    const request = createRequest(db, note, 1, 'Texto', 'Traducilo al inglés')

    expect(request.agentName).toBe('General')
    expect(request.agentId).toBeNull()
  })

  it('en un empate gana el agente creado primero', () => {
    db.prepare('DELETE FROM agents').run()
    const insert = db.prepare(
      'INSERT INTO agents (id, name, instructions, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    )
    insert.run('nuevo', 'Dos', 'Acortá.', NOW + 1, NOW + 1)
    insert.run('viejo', 'Uno', 'Acortá.', NOW, NOW)

    expect(createRequest(db, note, 1, 'Texto', 'acortalo').agentId).toBe('viejo')
  })

  it('lista los pedidos en orden de creación', () => {
    const second = createRequest(db, note, 5, 'Dos', 'Resumí', NOW + 1)
    const first = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    const third = createRequest(db, note, 9, 'Tres', 'Resumí', NOW + 1)

    expect(listRequests(db)).toEqual([first, second, third])
  })

  it.each(['', '   \n\t'])('rechaza un pedido vacío al crear: %j', (prompt) => {
    expect(() => createRequest(db, note, 1, 'Texto', prompt)).toThrow('Falta el pedido')
    expect(listRequests(db)).toEqual([])
  })

  it.each(['', '  '])('rechaza un pedido vacío al editar: %j', (prompt) => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto', NOW)

    expect(() => updateRequest(db, request.id, prompt)).toThrow('Falta el pedido')
    expect(listRequests(db)).toEqual([request])
  })

  it.each([0, -1, 1.5, Number.NaN])('rechaza la línea %s', (line) => {
    expect(() => createRequest(db, note, line, 'Texto', 'Resumí')).toThrow('Línea no válida')
    expect(listRequests(db)).toEqual([])
  })

  it('rechaza una nota que no existe', () => {
    expect(() => createRequest(db, 'no-existe', 1, 'Texto', 'Resumí')).toThrow('Nota no encontrada')
    expect(listRequests(db)).toEqual([])
  })

  it('rechaza una nota que está en la papelera, hasta que se restaura', () => {
    trashNote(db, note)

    expect(() => createRequest(db, note, 1, 'Texto', 'Resumí')).toThrow(
      'La nota está en la papelera'
    )
    expect(listRequests(db)).toEqual([])

    restoreNote(db, note)
    expect(createRequest(db, note, 1, 'Texto', 'Resumí').noteId).toBe(note)
  })

  it('al editar vuelve a elegir el agente', () => {
    const request = createRequest(db, note, 2, 'Texto', 'Resumí esto', NOW)

    const updated = updateRequest(db, request.id, ' Corregí la ortografía ', NOW + 1_000)

    expect(updated).toEqual({
      ...request,
      agentId: agentId(db, 'Corrector'),
      agentName: 'Corrector',
      prompt: 'Corregí la ortografía',
      updatedAt: NOW + 1_000
    })
    expect(updateRequest(db, request.id, 'Traducilo').agentName).toBe('General')
    expect(listRequests(db)).toHaveLength(1)
  })

  it('no edita un pedido que no existe', () => {
    expect(() => updateRequest(db, 'no-existe', 'Resumí')).toThrow('Pedido no encontrado')
  })

  it('guarda la línea y el texto nuevos sin volver a elegir el agente', () => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto', NOW)
    db.prepare('DELETE FROM agents').run()

    const updated = updateRequest(db, request.id, { line: 7, original: 'Otro\ntexto' }, NOW + 1)

    expect(updated).toEqual({
      ...request,
      agentId: null,
      line: 7,
      original: 'Otro\ntexto',
      updatedAt: NOW + 1
    })
    expect(listRequests(db)).toEqual([updated])
  })

  it('cambia la línea, el texto o el pedido por separado o juntos', () => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto', NOW)

    expect(updateRequest(db, request.id, { line: 3 })).toMatchObject({
      line: 3,
      original: 'Texto',
      prompt: 'Resumí esto'
    })
    expect(updateRequest(db, request.id, { original: 'Nuevo' })).toMatchObject({
      line: 3,
      original: 'Nuevo'
    })
    expect(updateRequest(db, request.id, { prompt: ' Corregí ', line: 5 })).toMatchObject({
      prompt: 'Corregí',
      agentName: 'Corrector',
      line: 5,
      original: 'Nuevo'
    })
  })

  it.each([
    [{ line: 0 }, 'Línea no válida'],
    [{ line: 1.5 }, 'Línea no válida'],
    [{ original: '' }, 'Falta el texto del párrafo'],
    [{ original: ' \n ' }, 'Falta el texto del párrafo'],
    [{ prompt: '  ' }, 'Falta el pedido'],
    [{ line: 2, original: '' }, 'Falta el texto del párrafo'],
    [{}, 'No hay nada que cambiar']
  ])('rechaza el cambio %j sin tocar el pedido', (changes, message) => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto', NOW)

    expect(() => updateRequest(db, request.id, changes)).toThrow(message)
    expect(listRequests(db)).toEqual([request])
  })

  it('no cambia la ubicación de un pedido que no existe', () => {
    expect(() => updateRequest(db, 'no-existe', { line: 2 })).toThrow('Pedido no encontrado')
  })

  it('quita un pedido', () => {
    const kept = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    const removed = createRequest(db, note, 3, 'Dos', 'Resumí', NOW + 1)

    removeRequest(db, removed.id)

    expect(listRequests(db)).toEqual([kept])
    expect(() => removeRequest(db, removed.id)).toThrow('Pedido no encontrado')
  })

  it('los pedidos de una nota en la papelera se listan, se editan y se quitan', () => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto')
    trashNote(db, note)

    expect(listRequests(db)).toEqual([request])
    expect(updateRequest(db, request.id, 'Corregí').agentName).toBe('Corrector')
    removeRequest(db, request.id)
    expect(listRequests(db)).toEqual([])
  })

  it('si se borra el agente, el pedido conserva su nombre', () => {
    const request = createRequest(db, note, 1, 'Texto', 'Resumí esto')

    db.prepare('DELETE FROM agents WHERE id = ?').run(request.agentId)

    expect(listRequests(db)).toEqual([{ ...request, agentId: null }])
  })

  it('vaciar la papelera borra los pedidos de esas notas y no los demás', () => {
    const other = noteId(db, 'Lecturas pendientes')
    createRequest(db, note, 1, 'Uno', 'Resumí')
    createRequest(db, note, 3, 'Dos', 'Corregí')
    const kept = createRequest(db, other, 1, 'Tres', 'Resumí')
    trashNote(db, note)

    expect(emptyTrash(db)).toBe(1)
    expect(listRequests(db)).toEqual([kept])
  })

  const durationOf = (name: string): number => (name === 'Corrector' ? 5 : 8)

  it('envía todos los borradores con su demora y los devuelve', () => {
    const other = noteId(db, 'Lecturas pendientes')
    const first = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    const second = createRequest(db, other, 3, 'Dos', 'Corregí', NOW + 1)

    const sent = sendDrafts(db, durationOf, NOW + 100)

    const working = { status: 'working', startedAt: NOW + 100, updatedAt: NOW + 100 }
    expect(sent).toEqual([
      { ...first, ...working, durationMs: 8 },
      { ...second, ...working, durationMs: 5 }
    ])
    expect(listRequests(db)).toEqual(sent)
    expect(sendDrafts(db, durationOf)).toEqual([])
  })

  it('no envía los pedidos de notas en la papelera', () => {
    createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    trashNote(db, note)

    expect(sendDrafts(db, durationOf)).toEqual([])
    expect(listRequests(db)[0].status).toBe('draft')
  })

  it('detener devuelve a borrador solo a los que trabajan', () => {
    const first = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    const second = createRequest(db, note, 3, 'Dos', 'Corregí', NOW + 1)
    sendDrafts(db, durationOf, NOW + 100)
    const finished = finishRequest(db, first.id, 'Listo', 'Uno', NOW + 200)

    expect(stopRequests(db, NOW + 300)).toEqual([{ ...second, updatedAt: NOW + 300 }])
    expect(listRequests(db)).toEqual([finished, { ...second, updatedAt: NOW + 300 }])
    expect(stopRequests(db)).toEqual([])
  })

  it('solo se termina o se devuelve un pedido que está trabajando', () => {
    const request = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)

    expect(finishRequest(db, request.id, 'Listo', 'Uno')).toBeUndefined()
    expect(returnToDraft(db, request.id)).toBeUndefined()
    expect(finishRequest(db, 'no-existe', 'Listo', 'Uno')).toBeUndefined()
    expect(listRequests(db)).toEqual([request])
  })

  it('cambiar lo que se pide olvida el error; mover el párrafo no', () => {
    const { id } = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    sendDrafts(db, durationOf)
    returnToDraft(db, id, 'Sin conexión')

    expect(updateRequest(db, id, { line: 3 }).error).toBe('Sin conexión')
    expect(updateRequest(db, id, { prompt: 'Corregí' }).error).toBeNull()
  })

  /** Three paragraphs, each with a proposal of two lines more. */
  const proposals = (): AgentRequest[] => {
    updateNote(db, note, { title: 'Plan', body: 'Uno\n\nDos\n\nTres' }, NOW)
    createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    createRequest(db, note, 3, 'Dos', 'Resumí', NOW)
    createRequest(db, note, 5, 'Tres', 'Resumí', NOW)
    return sendDrafts(db, durationOf, NOW).map(({ id, original }) =>
      finishRequest(db, id, `${original}\n- a\n- b`, original, NOW)!
    )
  }

  it('aceptar pone la propuesta en la nota y corre las líneas de los que siguen', () => {
    const [first, second, third] = proposals()

    const accepted = acceptRequest(db, second.id, NOW + 100)

    expect(accepted.note).toMatchObject({
      title: 'Plan',
      body: 'Uno\n\nDos\n- a\n- b\n\nTres',
      updatedAt: NOW + 100
    })
    expect(accepted.request).toEqual({ ...second, status: 'accepted', updatedAt: NOW + 100 })
    expect(listRequests(db).map((r) => [r.id, r.status, r.line])).toEqual([
      [first.id, 'review', 1],
      [second.id, 'accepted', 3],
      [third.id, 'review', 7]
    ])
    expect(() => acceptRequest(db, second.id)).toThrow('no está para revisar')
  })

  it('descartar no toca la nota', () => {
    const [first] = proposals()

    expect(discardRequest(db, first.id, NOW + 100)).toMatchObject({ status: 'discarded' })
    expect(getNote(db, note)?.body).toBe('Uno\n\nDos\n\nTres')
    expect(() => discardRequest(db, first.id)).toThrow('no está para revisar')
  })

  it('si no se puede aplicar, la propuesta sigue para revisar', () => {
    const [first, second] = proposals()
    updateNote(db, note, { title: 'Plan', body: 'Otro\n\nDos' })
    expect(() => acceptRequest(db, first.id)).toThrow('El párrafo cambió')

    trashNote(db, note)
    expect(() => acceptRequest(db, second.id)).toThrow('papelera')

    expect(listRequests(db).map((r) => r.status)).toEqual(['review', 'review', 'review'])
    expect(getNote(db, note)?.body).toBe('Otro\n\nDos')
  })

  it('al cerrar guarda dónde quedó cada pedido y sigue si uno ya no está', () => {
    const moved = createRequest(db, note, 1, 'Uno', 'Resumí', NOW)
    const removed = createRequest(db, note, 3, 'Dos', 'Corregí', NOW + 1)
    const place = { line: 5, original: 'Uno más' }

    saveRequests(
      db,
      {
        moves: [
          ['no-existe', place],
          [moved.id, place]
        ],
        removals: ['no-existe', removed.id]
      },
      NOW + 100
    )

    expect(listRequests(db)).toEqual([{ ...moved, ...place, updatedAt: NOW + 100 }])
  })
})

describe('pedidos en una base que ya existe', () => {
  let dir: string
  let path: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'requests.db')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('agrega el motivo del error a una tabla que no lo tenía', () => {
    const old = openDatabase(path, NOW, true)
    const request = createRequest(old, noteId(old, 'Checklist de deploy'), 1, 'Uno', 'Resumí')
    old.exec('ALTER TABLE requests DROP COLUMN error')
    old.close()

    const db = openDatabase(path, NOW)
    const requests = listRequests(db)
    db.close()

    expect(requests).toEqual([request])
  })

  it('crea la tabla al abrir y guarda los pedidos entre aperturas', () => {
    const old = openDatabase(path, NOW, true)
    old.exec('DROP TABLE requests')
    old.close()

    const first = openDatabase(path, NOW)
    const request = createRequest(first, noteId(first, 'Checklist de deploy'), 1, 'Uno', 'Resumí')
    first.close()

    const db = openDatabase(path, NOW + 1_000)
    const requests = listRequests(db)
    db.close()

    expect(requests).toEqual([request])
  })
})
