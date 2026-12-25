import type Database from 'better-sqlite3'
import type { AgentRequest } from '../../shared/types'
import { listAgents } from '../db/agents'
import { finishRequest, returnToDraft, sendDrafts, stopRequests } from '../db/requests'
import type { AgentEngine, AgentJob } from './simulator'

export type AgentRunner = {
  /** Sends every draft to its agent; all of them work at once. */
  sendAll: () => AgentRequest[]
  /** The ones working go back to draft; the finished ones stay for review. */
  stopAll: () => AgentRequest[]
  /** Forgets the work in progress without touching the database, which is about to close. */
  cancelAll: () => void
}

export function createRunner(
  db: Database.Database,
  engine: AgentEngine,
  onChanged: (requests: AgentRequest[]) => void
): AgentRunner {
  const running = new Map<string, ReturnType<typeof setTimeout>>()

  // Nobody is working yet: what a closed app left as working goes back to draft
  stopRequests(db)

  const start = ({ id, durationMs }: AgentRequest, job: AgentJob): void => {
    const timer = setTimeout(async () => {
      let proposal: string | null = null
      try {
        proposal = await engine.propose(job)
      } catch (error) {
        console.error(`El agente ${job.agentName} falló con el pedido ${id}`, error)
      }
      // Stopped while the proposal was being made
      if (running.get(id) !== timer) return
      running.delete(id)

      const changed =
        proposal === null ? returnToDraft(db, id) : finishRequest(db, id, proposal, job.text)
      // None if the request was deleted meanwhile
      if (changed) onChanged([changed])
    }, durationMs ?? 0)
    running.set(id, timer)
  }

  const cancelAll = (): void => {
    running.forEach(clearTimeout)
    running.clear()
  }

  return {
    sendAll: () => {
      const instructions = new Map(listAgents(db).map((agent) => [agent.id, agent.instructions]))
      const sent = sendDrafts(db, engine.durationOf)
      for (const request of sent) {
        start(request, {
          agentName: request.agentName,
          prompt: request.prompt,
          text: request.original,
          instructions: instructions.get(request.agentId ?? '') ?? ''
        })
      }
      if (sent.length > 0) onChanged(sent)
      return sent
    },
    stopAll: () => {
      cancelAll()
      const stopped = stopRequests(db)
      if (stopped.length > 0) onChanged(stopped)
      return stopped
    },
    cancelAll
  }
}
