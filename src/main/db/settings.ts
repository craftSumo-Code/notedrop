import type Database from 'better-sqlite3'
import { themes } from '../../shared/types'
import type { Theme } from '../../shared/types'

const THEME_KEY = 'theme'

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
