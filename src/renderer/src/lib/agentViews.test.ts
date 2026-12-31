import { describe, expect, it } from 'vitest'
import type { AgentRequest, Note, RequestStatus } from '../../../shared/types'
import {
  agentViewFromKey,
  agentViewKey,
  agentViews,
  badgeLabel,
  isSummarizing,
  noteBadges,
  summarizes,
  workingText,
  workingTitle,
  countRequests,
  defaultAgentView,
  draftsByNote,
  draftSummary,
  groupByNote,
  groupsSummary,
  pendingLabel,
  pendingTotal,
  toggled,
  countWorking,
  stopTitle
} from './agentViews'

function note(id: string, deletedAt: number | null = null): Note {
  return {
    id,
    title: id,
    body: '',
    notebookId: 'nb',
    notebook: 'nb',
    tags: [],
    favorite: false,
    status: 'none',
    deletedAt,
    createdAt: 0,
    updatedAt: 0
  }
}

function request(noteId: string, status: RequestStatus): AgentRequest {
  return {
    id: `${noteId}-${status}`,
    noteId,
    agentId: null,
    agentName: 'General',
    prompt: 'Resumí',
    line: 1,
    original: '',
    result: null,
    status,
    startedAt: null,
    error: null,
    durationMs: null,
    finishedAt: null,
    createdAt: 0,
    updatedAt: 0
  }
}

describe('vistas de agentes', () => {
  it('cada vista tiene su clave y las demás claves no son de agentes', () => {
    for (const view of agentViews) {
      expect(agentViewFromKey(agentViewKey(view))).toBe(view)
    }
    for (const key of ['all', 'favorites', 'trash', 'status:active', 'agents', 'drafts']) {
      expect(agentViewFromKey(key)).toBeUndefined()
    }
  })

  it('cuenta borradores, en curso y para revisar, y no los resueltos', () => {
    const counts = countRequests(
      [
        request('a', 'draft'),
        request('b', 'draft'),
        request('a', 'working'),
        request('a', 'review'),
        request('a', 'accepted'),
        request('a', 'discarded')
      ],
      [note('a'), note('b')]
    )

    expect(counts).toEqual({ drafts: 2, working: 1, review: 1 })
    expect(pendingTotal(counts)).toBe(4)
  })

  it('no cuenta los pedidos de notas en la papelera ni de notas que ya no están', () => {
    const counts = countRequests(
      [request('a', 'draft'), request('b', 'working'), request('c', 'review')],
      [note('a'), note('b', 1)]
    )

    expect(counts).toEqual({ drafts: 1, working: 0, review: 0 })
  })

  it.each([
    [{ drafts: 0, working: 0, review: 0 }, 'drafts'],
    [{ drafts: 3, working: 0, review: 0 }, 'drafts'],
    [{ drafts: 3, working: 0, review: 1 }, 'review'],
    [{ drafts: 3, working: 2, review: 1 }, 'working'],
    [{ drafts: 0, working: 1, review: 0 }, 'working']
  ])('con %o abre en %s', (counts, view) => {
    expect(defaultAgentView(counts)).toBe(view)
  })

  it('describe los pendientes en la etiqueta del robot', () => {
    expect(pendingLabel({ drafts: 0, working: 0, review: 0 })).toBe('Agentes')
    expect(pendingLabel({ drafts: 4, working: 0, review: 0 })).toBe('Agentes: 4 en borrador')
    expect(pendingLabel({ drafts: 1, working: 3, review: 1 })).toBe(
      'Agentes: 3 en curso, 1 para revisar, 1 en borrador'
    )
  })
})

describe('borradores por nota', () => {
  it('cuenta solo los borradores de notas fuera de la papelera', () => {
    const notes = [note('a'), note('b'), note('c', 1)]
    const requests = [
      request('a', 'draft'),
      request('a', 'draft'),
      request('b', 'working'),
      request('c', 'draft')
    ]

    expect([...draftsByNote(requests, notes)]).toEqual([['a', 2]])
  })

  it.each<[[string, number][], string, string]>([
    [[['a', 1]], '1 pedido en borrador', '1 en esta nota'],
    [[['a', 3]], '3 pedidos en borrador', '3 en esta nota'],
    [
      [
        ['a', 2],
        ['b', 1]
      ],
      '3 pedidos en borrador',
      '2 en esta nota, 1 en otra'
    ],
    [[['b', 2]], '2 pedidos en borrador', '2 en otra'],
    [
      [
        ['b', 1],
        ['c', 1]
      ],
      '2 pedidos en borrador',
      '2 en otras'
    ]
  ])('la barra resume %j', (drafts, title, detail) => {
    expect(draftSummary(new Map(drafts), 'a')).toEqual({ title, detail })
  })

  it('sin borradores no hay barra', () => {
    expect(draftSummary(new Map(), 'a')).toBeNull()
  })
})

describe('pedidos agrupados por nota', () => {
  const edited = (id: string, updatedAt: number, deletedAt: number | null = null): Note => ({
    ...note(id, deletedAt),
    updatedAt
  })
  const at = (noteId: string, line: number): AgentRequest => ({
    ...request(noteId, 'draft'),
    id: `${noteId}-${line}`,
    line
  })
  const shape = (requests: AgentRequest[], notes: Note[]): [string, number[]][] =>
    groupByNote(requests, notes).map((g) => [g.note.id, g.requests.map((r) => r.line)])

  it('pone primero la nota editada más recientemente y ordena sus pedidos por línea', () => {
    const notes = [edited('vieja', 1), edited('nueva', 3), edited('media', 2)]
    const requests = [at('vieja', 1), at('nueva', 7), at('nueva', 3), at('nueva', 5)]

    expect(shape(requests, notes)).toEqual([
      ['nueva', [3, 5, 7]],
      ['vieja', [1]]
    ])
  })

  it('deja fuera las notas de la papelera, las que ya no están y las que no tienen pedidos', () => {
    const notes = [edited('a', 1), edited('borrada', 2, 5), edited('sin', 3)]
    const requests = [at('a', 1), at('borrada', 1), at('perdida', 1)]

    expect(shape(requests, notes)).toEqual([['a', [1]]])
    expect(shape([at('borrada', 1)], notes)).toEqual([])
    expect(shape([], notes)).toEqual([])
  })

  it('agrupa lo que recibe, sea cual sea su estado', () => {
    const groups = groupByNote([request('a', 'working'), request('a', 'review')], [note('a')])

    expect(groups[0].requests.map((r) => r.status)).toEqual(['working', 'review'])
  })

  it.each<[[string, number][], string]>([
    [[['a', 1]], '1 pedido en 1 nota'],
    [[['a', 3]], '3 pedidos en 1 nota'],
    [
      [
        ['a', 3],
        ['b', 1]
      ],
      '4 pedidos en 2 notas'
    ]
  ])('cuenta %j', (perNote, text) => {
    const requests = perNote.flatMap(([id, total]) =>
      Array.from({ length: total }, (_, i) => at(id, i + 1))
    )

    expect(groupsSummary(groupByNote(requests, [note('a'), note('b')]))).toBe(text)
  })

  it('plegar agrega el id y desplegar lo quita, sin tocar el conjunto anterior', () => {
    const none = new Set<string>()
    const folded = toggled(none, 'a')

    expect([...folded]).toEqual(['a'])
    expect([...toggled(folded, 'b')]).toEqual(['a', 'b'])
    expect([...toggled(folded, 'a')]).toEqual([])
    expect([...none]).toEqual([])
    expect([...folded]).toEqual(['a'])
  })
})

describe('lo que dice cada nota en la lista', () => {
  const notes = [note('a'), note('b'), note('c'), note('d', 1)]

  it('muestra un solo estado: trabajando antes que para revisar y que borrador', () => {
    const badges = noteBadges(
      [
        request('a', 'draft'),
        request('a', 'review'),
        request('a', 'working'),
        request('b', 'draft'),
        request('b', 'review'),
        request('c', 'draft'),
        request('c', 'draft'),
        request('d', 'working')
      ],
      notes
    )

    expect(Object.fromEntries([...badges].map(([id, badge]) => [id, badgeLabel(badge)]))).toEqual({
      a: '1 trabajando',
      b: '1 para revisar',
      c: '2 en borrador'
    })
  })

  it('el robot escribe renglones solo cuando hay un resumen en curso', () => {
    const summary = { ...request('a', 'working'), agentName: 'Resumidor' }

    expect(summarizes('Resumidor')).toBe(true)
    expect(['Corrector', 'Ideas', 'Organizador', 'General'].some(summarizes)).toBe(false)
    expect(isSummarizing([request('a', 'working'), summary], notes)).toBe(true)
    expect(isSummarizing([request('a', 'working')], notes)).toBe(false)
    expect(isSummarizing([{ ...summary, status: 'review' }], notes)).toBe(false)
  })
})

describe('los textos de lo que está en curso', () => {
  it.each([
    ['Resumidor', 'resumiendo'],
    ['Corrector', 'corrigiendo'],
    ['Ideas', 'pensando ideas'],
    ['Organizador', 'armando la checklist'],
    ['Redactor', 'escribiendo'],
    ['General', 'trabajando'],
    ['constructor', 'trabajando']
  ])('%s está %s, con el tiempo que lleva', (agent, activity) => {
    expect(workingText(agent, 1_000, 9_900)).toBe(`${activity}, 8 s`)
  })

  it('no cuenta tiempo negativo ni sin hora de inicio', () => {
    expect(workingText('Ideas', 5_000, 1_000)).toBe('pensando ideas, 0 s')
    expect(workingText('Ideas', null, 1_000)).toBe('pensando ideas, 0 s')
  })

  it('cuenta los agentes en singular y plural', () => {
    expect(workingTitle(1)).toBe('1 agente trabajando')
    expect(workingTitle(3)).toBe('3 agentes trabajando')
  })
})

describe('detener todo', () => {
  it.each([
    [1, '¿Detener 1 en curso?'],
    [2, '¿Detener los 2 en curso?'],
    [11, '¿Detener los 11 en curso?']
  ])('con %i pregunta %s', (working, title) => {
    expect(stopTitle(working)).toBe(title)
  })

  it('cuenta todo lo que está trabajando, también lo de notas en la papelera', () => {
    const requests = [
      request('a', 'working'),
      request('borrada', 'working'),
      request('a', 'draft'),
      request('a', 'review')
    ]

    expect(countWorking(requests)).toBe(2)
    expect(countRequests(requests, [note('a'), note('borrada', 1)]).working).toBe(1)
  })
})
