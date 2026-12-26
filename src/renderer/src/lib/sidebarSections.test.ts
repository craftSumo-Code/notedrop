import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SIDEBAR_SECTIONS,
  loadSidebarSections,
  parseSidebarSections,
  saveSidebarSections
} from './sidebarSections'

const saved = { notebooks: false, status: true, tags: false, expanded: ['a', 'b'] }

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('parseSidebarSections', () => {
  it('lee un estado guardado válido', () => {
    expect(parseSidebarSections(JSON.stringify(saved))).toEqual(saved)
  })

  it('sin nada guardado, abre las secciones y deja los notebooks cerrados', () => {
    expect(parseSidebarSections(null)).toEqual({
      notebooks: true,
      status: true,
      tags: true,
      expanded: []
    })
  })

  it.each([
    '',
    'basura',
    '{"notebooks":false',
    'null',
    '1',
    '"abierto"',
    '[]',
    '{}',
    JSON.stringify({ ...saved, notebooks: 'false' }),
    JSON.stringify({ ...saved, status: 0 }),
    JSON.stringify({ ...saved, tags: null }),
    JSON.stringify({ ...saved, expanded: 'a' }),
    JSON.stringify({ ...saved, expanded: ['a', 2] })
  ])('usa el estado inicial si lo guardado es %j', (value) => {
    expect(parseSidebarSections(value)).toEqual(DEFAULT_SIDEBAR_SECTIONS)
  })
})

describe('loadSidebarSections y saveSidebarSections', () => {
  it('lo que se guarda se vuelve a leer', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    saveSidebarSections(saved)
    expect(loadSidebarSections()).toEqual(saved)
  })

  it('usa el estado inicial si la lectura lanza una excepción', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('ilegible')
      }
    })
    expect(loadSidebarSections()).toEqual(DEFAULT_SIDEBAR_SECTIONS)
  })

  it('un fallo al guardar no se propaga', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('lleno')
      }
    })
    expect(() => saveSidebarSections(saved)).not.toThrow()
  })
})
