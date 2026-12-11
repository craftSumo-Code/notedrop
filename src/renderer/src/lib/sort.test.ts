import { describe, expect, it } from 'vitest'
import type { Note } from '../../../shared/types'
import { DEFAULT_SORT, nextSort, parseSort, sortNotes } from './sort'

function note(id: string, title: string, createdAt: number, updatedAt: number): Note {
  return {
    id,
    title,
    body: '',
    notebookId: 'nb',
    notebook: 'nb',
    tags: [],
    favorite: false,
    status: 'none',
    deletedAt: null,
    createdAt,
    updatedAt
  }
}

const notes = [note('a', 'banana', 1, 30), note('b', 'Árbol', 3, 10), note('c', 'cama', 2, 20)]
const ids = (list: Note[]): string[] => list.map((n) => n.id)

describe('sortNotes', () => {
  it('ordena por fecha de edición, de la más nueva a la más vieja', () => {
    expect(ids(sortNotes(notes, { field: 'updatedAt', dir: 'desc' }))).toEqual(['a', 'c', 'b'])
  })

  it('ordena por fecha de creación ascendente', () => {
    expect(ids(sortNotes(notes, { field: 'createdAt', dir: 'asc' }))).toEqual(['a', 'c', 'b'])
  })

  it('ordena por título ignorando tildes y mayúsculas', () => {
    expect(ids(sortNotes(notes, { field: 'title', dir: 'asc' }))).toEqual(['b', 'a', 'c'])
  })

  it('no modifica la lista original', () => {
    sortNotes(notes, { field: 'title', dir: 'asc' })
    expect(ids(notes)).toEqual(['a', 'b', 'c'])
  })
})

describe('nextSort', () => {
  it('elegir el mismo campo invierte la dirección', () => {
    expect(nextSort(DEFAULT_SORT, 'updatedAt')).toEqual({ field: 'updatedAt', dir: 'asc' })
  })

  it('elegir otro campo usa su dirección natural', () => {
    expect(nextSort(DEFAULT_SORT, 'title')).toEqual({ field: 'title', dir: 'asc' })
    expect(nextSort(DEFAULT_SORT, 'createdAt')).toEqual({ field: 'createdAt', dir: 'desc' })
  })
})

describe('parseSort', () => {
  it('lee un orden guardado válido', () => {
    expect(parseSort('{"field":"title","dir":"asc"}')).toEqual({ field: 'title', dir: 'asc' })
  })

  it('usa el orden por defecto si el valor falta o es inválido', () => {
    expect(parseSort(null)).toEqual(DEFAULT_SORT)
    expect(parseSort('basura')).toEqual(DEFAULT_SORT)
    expect(parseSort('{"field":"x","dir":"asc"}')).toEqual(DEFAULT_SORT)
  })
})
