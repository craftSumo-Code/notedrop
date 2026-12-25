import { randomUUID } from 'crypto'
import type Database from 'better-sqlite3'
import type { AgentRequest, RequestChanges } from '../../shared/types'
import { chooseAgent } from '../agents/choose'
import { listAgents } from './agents'
import { getNote } from './notes'

// Shown when no agent matches the prompt; it isn't a stored agent
const NO_AGENT_NAME = 'General'

const selectSql = `
  SELECT id, note_id AS noteId, agent_id AS agentId, agent_name AS agentName, prompt, line,
    original, result, status, started_at AS startedAt, duration_ms AS durationMs,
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
  SET prompt = ?, agent_id = ?, agent_name = ?, line = ?, original = ?, updated_at = ?
  WHERE id = ?
`

const deleteSql = `
  DELETE FROM requests WHERE id = ?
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

function agentFor(db: Database.Database, prompt: string): { id: string | null; name: string } {
  return chooseAgent(prompt, listAgents(db)) ?? { id: null, name: NO_AGENT_NAME }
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
    clean === undefined ? { id: current.agentId, name: current.agentName } : agentFor(db, clean)
  db.prepare(updateSql).run(
    clean ?? current.prompt,
    agent.id,
    agent.name,
    line ?? current.line,
    original ?? current.original,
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
