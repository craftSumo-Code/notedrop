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
