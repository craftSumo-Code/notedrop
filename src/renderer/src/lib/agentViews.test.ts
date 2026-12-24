import { describe, expect, it } from 'vitest'
import type { AgentRequest, Note, RequestStatus } from '../../../shared/types'
import {
  agentViewFromKey,
  agentViewKey,
  agentViews,
  countRequests,
  defaultAgentView,
  pendingLabel,
  pendingTotal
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
