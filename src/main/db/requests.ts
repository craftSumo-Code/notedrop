import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import { applyProposal } from '../../shared/blocks'
import { WRITE_PROMPT, WRITER } from '../../shared/writer'
import type {
  AcceptedRequest,
  AgentRequest,
  RequestChanges,
  UnsavedRequests
} from '../../shared/types'
import { chooseAgent } from '../agents/choose'
import { listAgents } from './agents'
import { getNote, updateNote } from './notes'

// Shown when no agent matches the prompt; it isn't a stored agent
const NO_AGENT_NAME = 'General'

const selectSql = `
  SELECT id, note_id AS noteId, agent_id AS agentId, agent_name AS agentName, prompt, line,
    original, result, status, error, started_at AS startedAt, duration_ms AS durationMs,
    finished_at AS finishedAt, created_at AS createdAt, updated_at AS updatedAt
  FROM requests
`

const listSql = `
  ${selectSql}
  ORDER BY created_at, rowid
`

const getSql = `
  ${selectSql}
  WHERE id = ?
`

const insertSql = `
  INSERT INTO requests (
    id, note_id, agent_id, agent_name, prompt, line, original, status, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
`

const updateSql = `
  UPDATE requests
  SET prompt = ?, agent_id = ?, agent_name = ?, line = ?, original = ?, error = ?, updated_at = ?
  WHERE id = ?
`

const deleteSql = `
  DELETE FROM requests WHERE id = ?
`

const sendableSql = `
  ${selectSql}
  WHERE status = 'draft' AND note_id IN (SELECT id FROM notes WHERE deleted_at IS NULL)
  ORDER BY created_at, rowid
`

const workingSql = `
  SELECT id FROM requests WHERE status = 'working' ORDER BY created_at, rowid
`

const startSql = `
  UPDATE requests
  SET status = 'working', error = NULL, started_at = ?, duration_ms = ?, updated_at = ?
  WHERE id = ?
`

const finishSql = `
  UPDATE requests
  SET status = 'review', result = ?, original = ?, finished_at = ?, updated_at = ?
  WHERE id = ? AND status = 'working'
`

const returnSql = `
  UPDATE requests
  SET status = 'draft', error = ?, started_at = NULL, duration_ms = NULL, updated_at = ?
  WHERE id = ? AND status = 'working'
`

const resolveSql = `
  UPDATE requests SET status = ?, updated_at = ? WHERE id = ? AND status = 'review'
`

// The ones already resolved keep the line they had
const shiftSql = `
  UPDATE requests SET line = line + ?
  WHERE note_id = ? AND line > ? AND status IN ('draft', 'working', 'review')
`

function cleanPrompt(prompt: string): string {
  const clean = prompt.trim()
  if (!clean) {
    throw new Error('Falta el pedido')
  }

  return clean
}

function checkLine(line: number): void {
  if (!Number.isInteger(line) || line < 1) {
    throw new Error('Línea no válida')
  }
}

/**
 * The writer only takes what its command asks for, and keeps it when the prompt changes: chosen by
 * its words, it would write whole texts for requests about a paragraph.
 */
function agentFor(
  db: Database.Database,
  prompt: string,
  current?: string
): { id: string | null; name: string } {
  const agents = listAgents(db)
  const writes = prompt === WRITE_PROMPT || current === WRITER
  const writer = writes ? agents.find(({ name }) => name === WRITER) : undefined
  const others = agents.filter(({ name }) => name !== WRITER)
  return writer ?? chooseAgent(prompt, others) ?? { id: null, name: NO_AGENT_NAME }
}

function getRequest(db: Database.Database, id: string): AgentRequest | undefined {
  return db.prepare(getSql).get(id) as AgentRequest | undefined
}

export function listRequests(db: Database.Database): AgentRequest[] {
  return db.prepare(listSql).all() as AgentRequest[]
}

export function createRequest(
  db: Database.Database,
  noteId: string,
  line: number,
  original: string,
  prompt: string,
  now = Date.now()
): AgentRequest {
  const clean = cleanPrompt(prompt)
  checkLine(line)

  const note = getNote(db, noteId)
  if (!note) {
    throw new Error('Nota no encontrada')
  }
  if (note.deletedAt !== null) {
    throw new Error('La nota está en la papelera')
  }

  const agent = agentFor(db, clean)
  const id = randomUUID()
  db.prepare(insertSql).run(id, noteId, agent.id, agent.name, clean, line, original, now, now)

  return getRequest(db, id) as AgentRequest
}

/** The agent is picked again only when what was asked changes. */
export function updateRequest(
  db: Database.Database,
  id: string,
  changes: string | RequestChanges,
  now = Date.now()
): AgentRequest {
  const { prompt, line, original } = typeof changes === 'string' ? { prompt: changes } : changes
  const clean = prompt === undefined ? undefined : cleanPrompt(prompt)
  if (line !== undefined) {
    checkLine(line)
  }
  if (original !== undefined && !original.trim()) {
    throw new Error('Falta el texto del párrafo')
  }
  if (clean === undefined && line === undefined && original === undefined) {
    throw new Error('No hay nada que cambiar')
  }

  const current = getRequest(db, id)
  if (!current) {
    throw new Error('Pedido no encontrado')
  }

  const agent =
    clean === undefined
      ? { id: current.agentId, name: current.agentName }
      : agentFor(db, clean, current.agentName)
  db.prepare(updateSql).run(
    clean ?? current.prompt,
    agent.id,
    agent.name,
    line ?? current.line,
    original ?? current.original,
    // Asking for something else leaves behind what went wrong
    clean === undefined || clean === current.prompt ? current.error : null,
    now,
    id
  )

  return getRequest(db, id) as AgentRequest
}

export function removeRequest(db: Database.Database, id: string): void {
  const result = db.prepare(deleteSql).run(id)
  if (result.changes === 0) {
    throw new Error('Pedido no encontrado')
  }
}

/** Best effort: one that fails, because it was already deleted, doesn't stop the others. */
export function saveRequests(
  db: Database.Database,
  { moves, removals }: UnsavedRequests,
  now = Date.now()
): void {
  const attempt = (save: () => void): void => {
    try {
      save()
    } catch {
      // Already deleted
    }
  }
  for (const id of removals) attempt(() => removeRequest(db, id))
  for (const [id, place] of moves) attempt(() => updateRequest(db, id, place, now))
}

/** Every draft of a note that isn't in the trash, or only one, starts working; returns them. */
export function sendDrafts(
  db: Database.Database,
  durationOf: (agentName: string) => number,
  now = Date.now(),
  only?: string
): AgentRequest[] {
  return db.transaction(() => {
    const drafts = db.prepare(sendableSql).all() as AgentRequest[]
    const chosen = only === undefined ? drafts : drafts.filter(({ id }) => id === only)
    return chosen.map(({ id, agentName }) => {
      db.prepare(startSql).run(now, durationOf(agentName), now, id)
      return getRequest(db, id) as AgentRequest
    })
  })()
}

/** Leaves a working request for review; `original` is the text the proposal was made from. */
export function finishRequest(
  db: Database.Database,
  id: string,
  result: string,
  original: string,
  now = Date.now()
): AgentRequest | undefined {
  const { changes } = db.prepare(finishSql).run(result, original, now, now, id)
  return changes > 0 ? getRequest(db, id) : undefined
}

/** `error` says why, for one that goes back because its agent failed. */
export function returnToDraft(
  db: Database.Database,
  id: string,
  error: string | null = null,
  now = Date.now()
): AgentRequest | undefined {
  const { changes } = db.prepare(returnSql).run(error, now, id)
  return changes > 0 ? getRequest(db, id) : undefined
}

/** Every working request goes back to draft; returns them. */
export function stopRequests(db: Database.Database, now = Date.now()): AgentRequest[] {
  return db.transaction(() => {
    const working = db.prepare(workingSql).all() as { id: string }[]
    return working.map(({ id }) => returnToDraft(db, id, null, now) as AgentRequest)
  })()
}

function resolveRequest(
  db: Database.Database,
  id: string,
  status: 'accepted' | 'discarded',
  now: number
): AgentRequest {
  const { changes } = db.prepare(resolveSql).run(status, now, id)
  if (changes === 0) {
    throw new Error('La propuesta no está para revisar')
  }
  return getRequest(db, id) as AgentRequest
}

/** Puts the proposal in the note, in the place of the paragraph it was made from. */
export function acceptRequest(
  db: Database.Database,
  id: string,
  now = Date.now()
): AcceptedRequest {
  return db.transaction(() => {
    const request = resolveRequest(db, id, 'accepted', now)
    const { noteId, line, original, result } = request
    const note = getNote(db, noteId)
    if (!note || note.deletedAt !== null) {
      throw new Error('La nota está en la papelera')
    }

    const body = note.body.replace(/\r\n?/g, '\n')
    const applied = applyProposal(body, { line, original, result: result ?? '' })
    if (!applied) {
      throw new Error('El párrafo cambió desde que se envió el pedido')
    }
    db.prepare(shiftSql).run(applied.growth, noteId, applied.line)
    return { note: updateNote(db, noteId, { title: note.title, body: applied.text }, now), request }
  })()
}

export function discardRequest(db: Database.Database, id: string, now = Date.now()): AgentRequest {
  return resolveRequest(db, id, 'discarded', now)
}
