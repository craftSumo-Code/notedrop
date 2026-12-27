import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './index'
import { getTheme, isTheme, saveTheme } from './settings'

describe('tema', () => {
  it('sigue al sistema mientras no se elige otro', () => {
    const db = openDatabase(':memory:')
    expect(getTheme(db)).toBe('system')
    db.close()
  })

  it('recuerda el último elegido al volver a abrir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    const path = join(dir, 'test.db')
    try {
      const db = openDatabase(path)
      saveTheme(db, 'dark')
      saveTheme(db, 'light')
      db.close()

      const reopened = openDatabase(path)
      expect(getTheme(reopened)).toBe('light')
      reopened.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('vuelve al del sistema si lo guardado no es un tema', () => {
    const db = openDatabase(':memory:')
    db.prepare(`INSERT INTO settings (key, value) VALUES ('theme', 'sepia')`).run()
    expect(getTheme(db)).toBe('system')
    db.close()
  })

  it.each(['sepia', '', null, undefined, 1])('no acepta %j', (value) => {
    expect(isTheme(value)).toBe(false)
  })
})
