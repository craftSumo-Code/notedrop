import type Database from 'better-sqlite3'
import type { AgentRequest } from '../../shared/types'
import { listAgents } from '../db/agents'
import { finishRequest, returnToDraft, sendDrafts, stopRequests } from '../db/requests'
import { AgentError } from './simulator'
import type { AgentEngine, AgentJob } from './simulator'

const UNKNOWN_ERROR = 'El agente no pudo responder. Probá de nuevo.'

type Run = { timer: ReturnType<typeof setTimeout>; abort: AbortController }

export type AgentRunner = {
  /** Sends every draft to its agent; all of them work at once. */
  sendAll: () => AgentRequest[]
  /** Sends one draft and leaves the others; empty if it can't be sent. */
  send: (id: string) => AgentRequest[]
  /** The ones working go back to draft; the finished ones stay for review. */
  stopAll: () => AgentRequest[]
  /** Forgets the work in progress without touching the database, which is about to close. */
  cancelAll: () => void
}

export function createRunner(
  db: Database.Database,
  /** Asked on every send, so what is under way keeps the engine it started with. */
  pickEngine: () => AgentEngine,
  onChanged: (requests: AgentRequest[]) => void
): AgentRunner {
  const running = new Map<string, Run>()

  // Nobody is working yet: what a closed app left as working goes back to draft
  stopRequests(db)

  const start = (engine: AgentEngine, { id, durationMs }: AgentRequest, job: AgentJob): void => {
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      let proposal: string | null = null
      let reason = UNKNOWN_ERROR
      try {
        proposal = await engine.propose(job, abort.signal)
      } catch (error) {
        // Stopping makes the call fail: nothing went wrong
        if (abort.signal.aborted) return
        if (error instanceof AgentError) reason = error.message
        console.error(`El agente ${job.agentName} falló con el pedido ${id}`, error)
      }
      // Stopped while the proposal was being made
      if (abort.signal.aborted) return
      running.delete(id)

      const changed =
        proposal === null
          ? returnToDraft(db, id, reason)
          : finishRequest(db, id, proposal, job.text)
      // None if the request was deleted meanwhile
      if (changed) onChanged([changed])
    }, durationMs ?? 0)
    running.set(id, { timer, abort })
  }

  const cancelAll = (): void => {
    for (const { timer, abort } of running.values()) {
      clearTimeout(timer)
      abort.abort()
    }
    running.clear()
  }

  const send = (only?: string): AgentRequest[] => {
    const engine = pickEngine()
    const instructions = new Map(listAgents(db).map((agent) => [agent.id, agent.instructions]))
    const sent = sendDrafts(db, engine.durationOf, Date.now(), only)
    for (const request of sent) {
      start(engine, request, {
        agentId: request.agentId,
        agentName: request.agentName,
        prompt: request.prompt,
        text: request.original,
        instructions: instructions.get(request.agentId ?? '') ?? ''
      })
    }
    if (sent.length > 0) onChanged(sent)
    return sent
  }

  return {
    sendAll: () => send(),
    send,
    stopAll: () => {
      cancelAll()
      const stopped = stopRequests(db)
      if (stopped.length > 0) onChanged(stopped)
      return stopped
    },
    cancelAll
  }
}
