import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type Database from 'better-sqlite3'
import type { AgentRequest } from '../../shared/types'
import { openDatabase } from '../db'
import { emptyTrash, listNotes, restoreNote, trashNote } from '../db/notes'
import { createRequest, listRequests, removeRequest, updateRequest } from '../db/requests'
import { createRunner } from './runner'
import type { AgentRunner } from './runner'
import { AgentError, createSimulator } from './simulator'
import type { AgentEngine, AgentJob } from './simulator'

const NOW = 1_800_000_000_000

function noteId(db: Database.Database, title: string): string {
  const found = listNotes(db).find((n) => n.title === title)
  if (!found) throw new Error(`Falta ${title}`)
  return found.id
}

describe('agentes trabajando', () => {
  let db: Database.Database
  let note: string
  let events: AgentRequest[][]
  let runner: AgentRunner

  const start = (engine: AgentEngine = createSimulator()): AgentRunner =>
    createRunner(
      db,
      () => engine,
      (requests) => events.push(requests)
    )

  const ask = (prompt: string, text = 'tendrian q ver. Y más', into = note): AgentRequest =>
    createRequest(db, into, 1, text, prompt)

  const statuses = (): string[] => listRequests(db).map((r) => r.status)

  const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    db = openDatabase(':memory:', NOW, true)
    note = noteId(db, 'Checklist de deploy')
    events = []
    runner = start()
  })

  afterEach(() => {
    runner.cancelAll()
    db.close()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('se puede enviar uno solo y los demás siguen en borrador', async () => {
    ask('Resumí esto')
    const { id } = ask('Corregí la ortografía')

    expect(runner.send(id).map((r) => r.id)).toEqual([id])
    expect(statuses()).toEqual(['draft', 'working'])
    await wait(5_000)
    expect(statuses()).toEqual(['draft', 'review'])

    // What isn't a draft any more is not sent again
    expect(runner.send(id)).toEqual([])
    expect(runner.send('otro')).toEqual([])
  })

  it('trabajan a la vez y cada uno termina con su demora', async () => {
    ask('Resumí esto')
    ask('Corregí la ortografía')
    ask('Proponé tres criterios')
    ask('Pasalo a una checklist')
    ask('Traducilo')

    const sent = runner.sendAll()

    expect(sent.map((r) => [r.agentName, r.status, r.startedAt, r.durationMs])).toEqual([
      ['Resumidor', 'working', NOW, 8_000],
      ['Corrector', 'working', NOW, 5_000],
      ['Ideas', 'working', NOW, 12_000],
      ['Organizador', 'working', NOW, 15_000],
      ['General', 'working', NOW, 10_000]
    ])
    expect(events).toEqual([sent])

    await wait(4_999)
    expect(events).toHaveLength(1)
    await wait(1)
    expect(statuses()).toEqual(['working', 'review', 'working', 'working', 'working'])
    expect(events[1]).toEqual([
      {
        ...sent[1],
        status: 'review',
        result: 'tendrían que ver. Y más',
        finishedAt: NOW + 5_000,
        updatedAt: NOW + 5_000
      }
    ])

    await wait(10_000)
    expect(events.slice(1).map(([r]) => r.agentName)).toEqual([
      'Corrector',
      'Resumidor',
      'General',
      'Ideas',
      'Organizador'
    ])
    expect(listRequests(db).map((r) => r.result)).toEqual([
      'tendrian q ver.',
      'tendrían que ver. Y más',
      'tendrian q ver. Y más\n1. Versión más corta\n2. Versión más formal\n3. Versión con un ejemplo',
      '- [ ] tendrian q ver.\n- [ ] Y más',
      'tendrian q ver. Y más (simulado)'
    ])
  })

  it('al agente le llegan su nombre, el pedido, el texto y sus instrucciones', async () => {
    const jobs: AgentJob[] = []
    runner = start({
      durationOf: () => 10,
      propose: async (job) => {
        jobs.push(job)
        return 'listo'
      }
    })
    ask('Corregí', 'Uno')
    ask('Traducilo', 'Dos')

    runner.sendAll()
    await wait(10)

    expect(jobs).toEqual([
      {
        agentId: expect.any(String),
        agentName: 'Corrector',
        prompt: 'Corregí',
        text: 'Uno',
        instructions: 'Corregí la ortografía y la puntuación, sin cambiar lo que dice.'
      },
      { agentId: null, agentName: 'General', prompt: 'Traducilo', text: 'Dos', instructions: '' }
    ])
  })

  it('sin borradores no pasa nada', () => {
    expect(runner.sendAll()).toEqual([])
    expect(runner.stopAll()).toEqual([])
    expect(events).toEqual([])
  })

  it('volver a enviar no reinicia a los que ya trabajan', async () => {
    const first = ask('Resumí')
    runner.sendAll()
    await wait(3_000)
    const second = ask('Resumí')

    expect(runner.sendAll().map((r) => r.id)).toEqual([second.id])
    await wait(5_000)

    expect(listRequests(db).map((r) => [r.id, r.status])).toEqual([
      [first.id, 'review'],
      [second.id, 'working']
    ])
  })

  it('detener a la mitad devuelve a borrador a los que trabajan y deja a los terminados', async () => {
    ask('Corregí')
    ask('Resumí')
    ask('Proponé opciones')
    runner.sendAll()
    await wait(6_000)

    const stopped = runner.stopAll()

    expect(stopped.map((r) => [r.agentName, r.status, r.startedAt, r.durationMs])).toEqual([
      ['Resumidor', 'draft', null, null],
      ['Ideas', 'draft', null, null]
    ])
    expect(events.at(-1)).toEqual(stopped)
    expect(vi.getTimerCount()).toBe(0)
    const after = listRequests(db)
    await wait(60_000)
    expect(listRequests(db)).toEqual(after)
    expect(statuses()).toEqual(['review', 'draft', 'draft'])

    // They can be sent again, and take their whole time
    runner.sendAll()
    await wait(8_000)
    expect(statuses()).toEqual(['review', 'review', 'working'])
  })

  it('lo que se propone después de detener se ignora, aunque se vuelva a enviar', async () => {
    const answers: ((proposal: string) => void)[] = []
    runner = start({
      durationOf: () => 10,
      propose: () => new Promise((resolve) => answers.push(resolve))
    })
    ask('Resumí')
    runner.sendAll()
    await wait(10)
    runner.stopAll()
    runner.sendAll()

    answers[0]('vieja')
    await wait(0)
    expect(statuses()).toEqual(['working'])

    await wait(10)
    answers[1]('nueva')
    await wait(0)
    expect(listRequests(db)[0]).toMatchObject({ status: 'review', result: 'nueva' })
  })

  it('si se edita mientras trabaja, no se reinicia y propone sobre lo que se envió', async () => {
    const request = ask('Corregí', 'tendrian razón')
    runner.sendAll()
    await wait(2_000)

    updateRequest(db, request.id, { prompt: 'Resumí', original: 'Otro texto', line: 4 })
    await wait(3_000)

    expect(listRequests(db)[0]).toMatchObject({
      status: 'review',
      original: 'tendrian razón',
      result: 'tendrían razón',
      line: 4,
      prompt: 'Resumí'
    })
  })

  it('un pedido quitado mientras trabaja no vuelve', async () => {
    const removed = ask('Resumí')
    runner.sendAll()
    removeRequest(db, removed.id)

    await wait(8_000)

    expect(listRequests(db)).toEqual([])
    expect(events).toHaveLength(1)
  })

  it('no envía los de la papelera', () => {
    const other = noteId(db, 'Lecturas pendientes')
    const kept = ask('Resumí', 'Uno', other)
    ask('Resumí')
    trashNote(db, note)

    expect(runner.sendAll().map((r) => r.id)).toEqual([kept.id])
    expect(statuses()).toEqual(['working', 'draft'])
  })

  it('la nota que va a la papelera mientras se trabaja igual queda para revisar', async () => {
    ask('Resumí')
    runner.sendAll()
    trashNote(db, note)

    await wait(8_000)

    expect(statuses()).toEqual(['review'])
    expect(events).toHaveLength(2)
  })

  it('la nota borrada mientras se trabaja se lleva el pedido sin fallar', async () => {
    const other = noteId(db, 'Lecturas pendientes')
    ask('Resumí')
    const kept = ask('Resumí', 'Otra', other)
    runner.sendAll()
    trashNote(db, note)
    emptyTrash(db)

    await wait(8_000)

    expect(listRequests(db).map((r) => [r.id, r.status])).toEqual([[kept.id, 'review']])
    expect(events.slice(1).map((requests) => requests.map((r) => r.id))).toEqual([[kept.id]])
  })

  it('si el agente falla, el pedido vuelve a borrador y se registra el error', async () => {
    const error = new Error('sin respuesta')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const simulator = createSimulator()
    runner = start({
      durationOf: simulator.durationOf,
      propose: async (job, signal) => {
        if (job.agentName === 'Corrector') throw error
        return simulator.propose(job, signal)
      }
    })
    const failing = ask('Corregí')
    ask('Resumí')
    runner.sendAll()

    await wait(8_000)

    expect(listRequests(db)[0]).toMatchObject({
      status: 'draft',
      startedAt: null,
      durationMs: null,
      result: null
    })
    expect(statuses()).toEqual(['draft', 'review'])
    expect(events[1]).toEqual([listRequests(db)[0]])
    expect(log).toHaveBeenCalledWith(expect.stringContaining(failing.id), error)
  })

  it('guarda por qué falló y lo olvida al volver a enviar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failures = [new AgentError('Sin conexión'), new Error('interno')]
    runner = start({
      durationOf: () => 10,
      propose: async () => {
        throw failures.shift()
      }
    })
    ask('Resumí')
    runner.sendAll()
    await wait(10)
    expect(listRequests(db)[0]).toMatchObject({ status: 'draft', error: 'Sin conexión' })

    expect(runner.sendAll()[0]).toMatchObject({ status: 'working', error: null })
    await wait(10)
    expect(listRequests(db)[0].error).toBe('El agente no pudo responder. Probá de nuevo.')
  })

  it.each(['stopAll', 'cancelAll'] as const)('%s corta la llamada sin dar error', async (stop) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    runner = start({
      durationOf: () => 0,
      propose: (_, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('cortada')))
        })
    })
    ask('Resumí')
    runner.sendAll()
    await wait(0)

    runner[stop]()
    await wait(0)

    expect(log).not.toHaveBeenCalled()
    expect(listRequests(db)[0].error).toBeNull()
    expect(statuses()).toEqual([stop === 'stopAll' ? 'draft' : 'working'])
  })

  it('lo que ya se envió sigue con el motor que tenía', async () => {
    const answering = (answer: string): AgentEngine => ({
      durationOf: () => 10,
      propose: async () => answer
    })
    let engine = answering('simulado')
    runner = createRunner(
      db,
      () => engine,
      () => {}
    )
    ask('Resumí')
    runner.sendAll()
    engine = answering('Claude')
    ask('Resumí')
    runner.sendAll()
    await wait(10)

    expect(listRequests(db).map((r) => r.result)).toEqual(['simulado', 'Claude'])
  })

  it('enviar dos veces seguidas deja un solo temporizador por pedido', () => {
    ask('Resumí')
    ask('Corregí')
    runner.sendAll()

    expect(runner.sendAll()).toEqual([])
    expect(vi.getTimerCount()).toBe(2)
  })

  it('detener cuando ya terminaron no cambia las propuestas ni avisa', async () => {
    ask('Resumí')
    runner.sendAll()
    await wait(8_000)
    const before = listRequests(db)

    expect(runner.stopAll()).toEqual([])
    expect(listRequests(db)).toEqual(before)
    expect(events).toHaveLength(2)
  })

  it('lo que está para revisar no se vuelve a enviar', async () => {
    ask('Resumí')
    runner.sendAll()
    await wait(8_000)

    expect(runner.sendAll()).toEqual([])
    expect(statuses()).toEqual(['review'])
  })

  it('detener con la nota en la papelera la devuelve a borrador, y al restaurar se envía', () => {
    ask('Resumí')
    runner.sendAll()
    trashNote(db, note)

    runner.stopAll()
    const sentWhileTrashed = runner.sendAll()
    restoreNote(db, note)

    expect(sentWhileTrashed).toEqual([])
    expect(statuses()).toEqual(['draft'])
    expect(runner.sendAll()).toHaveLength(1)
  })

  it('cancelar no toca la base, que se está por cerrar', async () => {
    ask('Resumí')
    runner.sendAll()

    runner.cancelAll()
    await wait(60_000)

    expect(vi.getTimerCount()).toBe(0)
    expect(statuses()).toEqual(['working'])
    expect(events).toHaveLength(1)
  })
})

describe('agentes al abrir la app', () => {
  let dir: string
  let path: string

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'runner.db')
  })

  afterEach(() => {
    vi.useRealTimers()
    rmSync(dir, { recursive: true, force: true })
  })

  it('lo que quedó trabajando vuelve a borrador; lo terminado queda para revisar', async () => {
    const first = openDatabase(path, NOW, true)
    const note = noteId(first, 'Checklist de deploy')
    createRequest(first, note, 1, 'Uno', 'Corregí')
    createRequest(first, note, 3, 'Dos', 'Resumí')
    const closing = createRunner(
      first,
      () => createSimulator(),
      () => {}
    )
    closing.sendAll()
    await vi.advanceTimersByTimeAsync(5_000)
    closing.cancelAll()
    first.close()

    const db = openDatabase(path, NOW)
    const events: AgentRequest[][] = []
    createRunner(
      db,
      () => createSimulator(),
      (requests) => events.push(requests)
    )
    const requests = listRequests(db)
    db.close()

    expect(requests.map((r) => [r.status, r.startedAt, r.durationMs, r.result])).toEqual([
      ['review', NOW, 5_000, 'Uno'],
      ['draft', null, null, null]
    ])
    expect(events).toEqual([])
  })
})
