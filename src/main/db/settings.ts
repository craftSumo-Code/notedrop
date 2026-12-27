import type Database from 'better-sqlite3'
import { GENERAL_AGENT, isModel, modelOf } from '../../shared/models'
import type { ModelChoices, ModelId } from '../../shared/models'
import { themes } from '../../shared/types'
import type { Theme } from '../../shared/types'
import { listAgents } from './agents'

const THEME_KEY = 'theme'
const MODEL_PREFIX = 'model:'

const saveSql = `
  INSERT INTO settings (key, value) VALUES (?, ?)
  ON CONFLICT (key) DO UPDATE SET value = excluded.value
`

export function isTheme(value: unknown): value is Theme {
  return themes.some((theme) => theme === value)
}

/** Follows the system until another theme is chosen. */
export function getTheme(db: Database.Database): Theme {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(THEME_KEY) as
    { value: string } | undefined
  return isTheme(row?.value) ? row.value : 'system'
}

export function saveTheme(db: Database.Database, theme: Theme): void {
  db.prepare(saveSql).run(THEME_KEY, theme)
}

const modelKey = (agentId: string): string => `${MODEL_PREFIX}${agentId}`

/** What was chosen for each agent; the ones that never got a model are missing. */
export function getModels(db: Database.Database): ModelChoices {
  const rows = db.prepare(`SELECT key, value FROM settings WHERE key LIKE 'model:%'`).all() as {
    key: string
    value: string
  }[]
  return Object.fromEntries(
    rows.flatMap(({ key, value }) =>
      isModel(value) ? [[key.slice(MODEL_PREFIX.length), value]] : []
    )
  )
}

export function saveModel(db: Database.Database, agentIds: string[], model: ModelId): ModelChoices {
  return db.transaction(() => {
    const save = db.prepare(saveSql)
    const agents = listAgents(db).map((agent) => agent.id)
    const choices = getModels(db)
    // The agents that exist keep the model they show: General's is only passed on to new ones
    if (agentIds.includes(GENERAL_AGENT)) {
      for (const id of agents) save.run(modelKey(id), modelOf(choices, id))
    }
    for (const id of agentIds) {
      if (id === GENERAL_AGENT || agents.includes(id)) save.run(modelKey(id), model)
    }
    return getModels(db)
  })()
}
