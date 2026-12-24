import type Database from 'better-sqlite3'
import type { Agent } from '../../shared/types'

const listSql = `
  SELECT id, name, instructions, created_at AS createdAt, updated_at AS updatedAt
  FROM agents ORDER BY created_at, rowid
`

export function listAgents(db: Database.Database): Agent[] {
  return db.prepare(listSql).all() as Agent[]
}
