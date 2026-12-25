import { describe, expect, it } from 'vitest'
import type { Notebook } from '../../../shared/types'
import { childrenOf, flattenTree, pathTo, subtreeIds, withSubtreeCounts } from './notebooks'

const notebooks: Notebook[] = [
  { id: 'A', name: 'A', parentId: null, icon: null },
  { id: 'B', name: 'B', parentId: 'A', icon: null },
  { id: 'C', name: 'C', parentId: 'B', icon: null },
  { id: 'D', name: 'D', parentId: null, icon: null }
]

describe('childrenOf', () => {
  it('sin padre devuelve los notebooks de la raíz, en orden', () => {
    expect(childrenOf(notebooks, null).map((nb) => nb.id)).toEqual(['A', 'D'])
  })

  it('con padre devuelve solo sus hijos directos', () => {
    expect(childrenOf(notebooks, 'A').map((nb) => nb.id)).toEqual(['B'])
    expect(childrenOf(notebooks, 'C')).toEqual([])
  })
})

describe('subtreeIds', () => {
  it('incluye al notebook y a todos sus descendientes', () => {
    expect(subtreeIds(notebooks, 'A')).toEqual(new Set(['A', 'B', 'C']))
  })

  it('un notebook sin hijos solo se incluye a sí mismo', () => {
    expect(subtreeIds(notebooks, 'D')).toEqual(new Set(['D']))
  })
})

describe('withSubtreeCounts', () => {
  it('suma a cada notebook las notas de sus descendientes', () => {
    const counts = { all: 6, favorites: 0, trash: 0, A: 1, B: 2, C: 3, t1: 4 }

    expect(withSubtreeCounts(counts, notebooks)).toEqual({
      all: 6,
      favorites: 0,
      trash: 0,
      A: 6,
      B: 5,
      C: 3,
      D: 0,
      t1: 4
    })
  })
})

describe('flattenTree', () => {
  it('devuelve el árbol en orden, cada padre seguido de sus hijos, con su profundidad', () => {
    expect(flattenTree(notebooks).map((e) => [e.notebook.id, e.depth])).toEqual([
      ['A', 0],
      ['B', 1],
      ['C', 2],
      ['D', 0]
    ])
  })

  it('saltea los excluidos y todo lo que cuelga de ellos', () => {
    expect(flattenTree(notebooks, new Set(['B'])).map((e) => e.notebook.id)).toEqual(['A', 'D'])
  })
})

describe('pathTo', () => {
  it('va desde la raíz hasta el notebook', () => {
    expect(pathTo(notebooks, 'C').map((nb) => nb.id)).toEqual(['A', 'B', 'C'])
    expect(pathTo(notebooks, 'D').map((nb) => nb.id)).toEqual(['D'])
  })

  it('sin notebook no hay camino', () => {
    expect(pathTo(notebooks, null)).toEqual([])
    expect(pathTo(notebooks, 'no está')).toEqual([])
  })
})
