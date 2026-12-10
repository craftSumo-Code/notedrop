import { describe, expect, it } from 'vitest'
import type { Note } from '../../../shared/types'
import { searchNotes } from './search'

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

  it('ignora los espacios de los extremos y mantiene el orden', () => {
    const found = searchNotes(notes, '  de  ')

    expect(titles(found)).toEqual([
      'Setup de Electron con Vite',
      'Ideas para la búsqueda',
      'Checklist de deploy'
    ])
  })
})
