import type { AgentRequest, Note, RequestStatus } from '../../../shared/types'

export const agentViews = ['drafts', 'working', 'review', 'agents'] as const
export type AgentView = (typeof agentViews)[number]

export type PendingView = Exclude<AgentView, 'agents'>
export type PendingCounts = Record<PendingView, number>

const viewOfStatus: Partial<Record<RequestStatus, PendingView>> = {
  draft: 'drafts',
  working: 'working',
  review: 'review'
}

export function agentViewKey(view: AgentView): string {
  return `agents:${view}`
}

export function agentViewFromKey(key: string): AgentView | undefined {
  return agentViews.find((view) => agentViewKey(view) === key)
}

/** Requests of notes in the trash are not pending: only active notes count. */
export function countRequests(requests: AgentRequest[], notes: Note[]): PendingCounts {
  const active = new Set(notes.filter((n) => n.deletedAt === null).map((n) => n.id))
  const counts: PendingCounts = { drafts: 0, working: 0, review: 0 }
  for (const request of requests) {
    const view = viewOfStatus[request.status]
    if (view && active.has(request.noteId)) {
      counts[view] += 1
    }
  }
  return counts
}

/** Drafts of each note that has any; notes in the trash don't count. */
export function draftsByNote(requests: AgentRequest[], notes: Note[]): Map<string, number> {
  const active = new Set(notes.filter((n) => n.deletedAt === null).map((n) => n.id))
  const drafts = new Map<string, number>()
  for (const { noteId, status } of requests) {
    if (status === 'draft' && active.has(noteId)) {
      drafts.set(noteId, (drafts.get(noteId) ?? 0) + 1)
    }
  }
  return drafts
}

export type NoteGroup = { note: Note; requests: AgentRequest[] }

/**
 * Puts each request under its note, in the order of its lines, with the last edited note first.
 * Notes in the trash don't show.
 */
export function groupByNote(requests: AgentRequest[], notes: Note[]): NoteGroup[] {
  return notes
    .filter((n) => n.deletedAt === null)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((note) => {
      const own = requests.filter((r) => r.noteId === note.id).sort((a, b) => a.line - b.line)
      return own.length > 0 ? [{ note, requests: own }] : []
    })
}

export function groupsSummary(groups: NoteGroup[]): string {
  const total = groups.reduce((sum, group) => sum + group.requests.length, 0)
  const requests = `${total} ${total === 1 ? 'pedido' : 'pedidos'}`
  return `${requests} en ${groups.length} ${groups.length === 1 ? 'nota' : 'notas'}`
}

/** A copy of the set with the id added or, if it was there, taken out. */
export function toggled(ids: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(ids)
  if (!next.delete(id)) {
    next.add(id)
  }
  return next
}

/** What the bar under the editor says, seen from a note; null without drafts. */
export function draftSummary(
  drafts: ReadonlyMap<string, number>,
  noteId: string
): { title: string; detail: string } | null {
  const total = [...drafts.values()].reduce((sum, count) => sum + count, 0)
  if (total === 0) {
    return null
  }
  const here = drafts.get(noteId) ?? 0
  const otherNotes = drafts.size - (here > 0 ? 1 : 0)
  const detail = [
    here > 0 && `${here} en esta nota`,
    total > here && `${total - here} en ${otherNotes > 1 ? 'otras' : 'otra'}`
  ]
    .filter(Boolean)
    .join(', ')
  return { title: `${total} ${total === 1 ? 'pedido' : 'pedidos'} en borrador`, detail }
}

export function pendingTotal({ drafts, working, review }: PendingCounts): number {
  return drafts + working + review
}

export function defaultAgentView({ working, review }: PendingCounts): PendingView {
  if (working > 0) {
    return 'working'
  }
  return review > 0 ? 'review' : 'drafts'
}

export function pendingLabel({ drafts, working, review }: PendingCounts): string {
  const parts = [
    working > 0 && `${working} en curso`,
    review > 0 && `${review} para revisar`,
    drafts > 0 && `${drafts} en borrador`
  ].filter(Boolean)
  return parts.length > 0 ? `Agentes: ${parts.join(', ')}` : 'Agentes'
}
