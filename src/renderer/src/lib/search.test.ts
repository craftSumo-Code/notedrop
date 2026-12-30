import { describe, expect, it } from 'vitest'
import type { Note } from '../../../shared/types'
import { searchByName, searchNotes } from './search'

function note(title: string, body: string): Note {
  return {
    id: title,
    title,
    body,
    notebookId: 'nb',
    notebook: 'Trabajo',
    tags: [],
    favorite: false,
    status: 'none',
    deletedAt: null,
    createdAt: 0,
    updatedAt: 0
  }
}

function titles(found: Note[]): string[] {
  return found.map((n) => n.title)
}

const notes = [
  note('Setup de Electron con Vite', 'Pasos para crear el proyecto con electron-vite.'),
  note('Ideas para la búsqueda', 'Indexar títulos y contenido.'),
  note('Checklist de deploy', 'Revisar variables de entorno y verificar logs.'),
  note('Lecturas pendientes', 'Artículos sobre sincronización offline-first y CRDT.')
]

describe('searchNotes', () => {
  it('sin texto devuelve todas las notas', () => {
    expect(searchNotes(notes, '')).toEqual(notes)
    expect(searchNotes(notes, '   ')).toEqual(notes)
  })

  it('busca en el título y en el texto', () => {
    expect(titles(searchNotes(notes, 'deploy'))).toEqual(['Checklist de deploy'])
    expect(titles(searchNotes(notes, 'CRDT'))).toEqual(['Lecturas pendientes'])
  })

  it('no distingue mayúsculas ni acentos', () => {
    expect(titles(searchNotes(notes, 'BUSQUEDA'))).toEqual(['Ideas para la búsqueda'])
    expect(titles(searchNotes(notes, 'sincronizacion'))).toEqual(['Lecturas pendientes'])
    expect(titles(searchNotes(notes, 'PÁSOS'))).toEqual(['Setup de Electron con Vite'])
  })

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(searchNotes(notes, 'zzz')).toEqual([])
  })

  it('deja la nota pedida aunque no coincida', () => {
    expect(titles(searchNotes(notes, 'crdt', 'Checklist de deploy'))).toEqual([
      'Checklist de deploy',
      'Lecturas pendientes'
    ])
  })

  it('ignora los espacios de los extremos y mantiene el orden', () => {
    const found = searchNotes(notes, '  de  ')

    expect(titles(found)).toEqual([
      'Setup de Electron con Vite',
      'Ideas para la búsqueda',
      'Checklist de deploy'
    ])
  })
})

describe('searchByName', () => {
  const items = [{ name: 'Diseño' }, { name: 'Trabajo' }, { name: 'Ideas de diseno' }]
  const names = (query: string): string[] => searchByName(items, query).map((item) => item.name)

  it('con el texto vacío o solo espacios devuelve todo', () => {
    expect(names('')).toEqual(['Diseño', 'Trabajo', 'Ideas de diseno'])
    expect(names('   ')).toEqual(['Diseño', 'Trabajo', 'Ideas de diseno'])
  })

  it('no distingue mayúsculas ni acentos, en los dos sentidos', () => {
    expect(names('diseno')).toEqual(['Diseño', 'Ideas de diseno'])
    expect(names('DISEÑO')).toEqual(['Diseño', 'Ideas de diseno'])
  })

  it('coincide en parte del nombre e ignora los espacios de los extremos', () => {
    expect(names('  baj  ')).toEqual(['Trabajo'])
  })

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(names('zzz')).toEqual([])
  })
})
