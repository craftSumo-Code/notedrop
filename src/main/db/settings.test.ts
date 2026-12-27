import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './index'
import { modelOf } from '../../shared/models'
import { listAgents } from './agents'
import { getModels, getTheme, isTheme, saveModel, saveTheme } from './settings'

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

describe('modelo de cada agente', () => {
  it('sin elegir, todos usan Opus', () => {
    const db = openDatabase(':memory:')
    expect(getModels(db)).toEqual({})
    expect(modelOf(getModels(db), listAgents(db)[0].id)).toBe('claude-opus-5-6')
    expect(modelOf(getModels(db), null)).toBe('claude-opus-5-6')
    db.close()
  })

  it('cambia solo los pedidos e ignora los agentes que no existen', () => {
    const db = openDatabase(':memory:')
    const [first, second] = listAgents(db)
    saveModel(db, [first.id, 'no-existe'], 'claude-haiku-5-5')

    expect(getModels(db)).toEqual({ [first.id]: 'claude-haiku-5-5' })
    expect(modelOf(getModels(db), second.id)).toBe('claude-opus-5-6')
    db.close()
  })

  it('el de General pasa a los agentes nuevos y no cambia el de los que ya están', () => {
    const db = openDatabase(':memory:')
    const [first, second] = listAgents(db)
    saveModel(db, [first.id], 'claude-haiku-5-5')
    const choices = saveModel(db, ['general'], 'claude-sonnet-5-6')

    expect(modelOf(choices, null)).toBe('claude-sonnet-5-6')
    expect(modelOf(choices, 'agente-nuevo')).toBe('claude-sonnet-5-6')
    expect(modelOf(choices, first.id)).toBe('claude-haiku-5-5')
    expect(modelOf(choices, second.id)).toBe('claude-opus-5-6')
    db.close()
  })

  it('Para todos los cambia a todos', () => {
    const db = openDatabase(':memory:')
    const ids = [...listAgents(db).map((agent) => agent.id), 'general']
    saveModel(db, ids, 'claude-haiku-5-5')

    expect(Object.keys(getModels(db)).sort()).toEqual(ids.sort())
    expect(new Set(Object.values(getModels(db)))).toEqual(new Set(['claude-haiku-5-5']))
    db.close()
  })

  it('un modelo guardado que ya no se ofrece no cuenta', () => {
    const db = openDatabase(':memory:')
    db.prepare(`INSERT INTO settings (key, value) VALUES ('model:general', 'otro')`).run()
    expect(getModels(db)).toEqual({})
    db.close()
  })
})
