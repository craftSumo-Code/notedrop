import { describe, expect, it } from 'vitest'
import type { Notebook } from '../../../shared/types'
import {
  childrenOf,
  flattenTree,
  pathTo,
  searchTree,
  subtreeIds,
  withoutNotebook,
  withSubtreeCounts
} from './notebooks'

const notebooks: Notebook[] = [
  { id: 'A', name: 'A', parentId: null, icon: null, inbox: false },
  { id: 'B', name: 'B', parentId: 'A', icon: null, inbox: false },
  { id: 'C', name: 'C', parentId: 'B', icon: null, inbox: false },
  { id: 'D', name: 'D', parentId: null, icon: null, inbox: false }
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

describe('pathTo', () => {
  const names = (list: Notebook[], id: string | null): string[] =>
    pathTo(list, id).map((nb) => nb.name)

  it('va de la raíz hasta el notebook pedido', () => {
    expect(names(notebooks, 'C')).toEqual(['A', 'B', 'C'])
  })

  it('un notebook de la raíz es su propia ruta', () => {
    expect(names(notebooks, 'D')).toEqual(['D'])
  })

  it('sin notebook o con un id desconocido no hay ruta', () => {
    expect(pathTo(notebooks, null)).toEqual([])
    expect(pathTo(notebooks, 'Z')).toEqual([])
  })

  it('al mover un notebook cambia su ruta y la de sus subnotebooks', () => {
    const moved = notebooks.map((nb) => (nb.id === 'B' ? { ...nb, parentId: 'D' } : nb))

    expect(names(moved, 'B')).toEqual(['D', 'B'])
    expect(names(moved, 'C')).toEqual(['D', 'B', 'C'])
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

describe('searchTree', () => {
  const tree: Notebook[] = [
    { id: 'trabajo', name: 'Trabajo', parentId: null, icon: null, inbox: false },
    { id: 'clientes', name: 'Clientes', parentId: 'trabajo', icon: null, inbox: false },
    { id: 'diseno', name: 'Diseño', parentId: 'clientes', icon: null, inbox: false },
    { id: 'archivo', name: 'Archivo', parentId: 'trabajo', icon: null, inbox: false },
    { id: 'casa', name: 'Casa', parentId: null, icon: null, inbox: false },
    { id: 'planos', name: 'Diseños de planos', parentId: 'casa', icon: null, inbox: false }
  ]
  const ids = (query: string, rootId: string | null = null): string[] =>
    searchTree(tree, query, rootId).map((nb) => nb.id)

  it('incluye cada coincidencia con toda su cadena de padres y nada más', () => {
    expect(ids('diseno')).toEqual(['trabajo', 'clientes', 'diseno', 'casa', 'planos'])
  })

  it('un notebook que coincide no arrastra a sus hijos', () => {
    expect(ids('trabajo')).toEqual(['trabajo'])
    expect(ids('clientes')).toEqual(['trabajo', 'clientes'])
  })

  it('desde un notebook busca solo en sus descendientes', () => {
    expect(ids('diseno', 'trabajo')).toEqual(['clientes', 'diseno'])
    expect(ids('trabajo', 'trabajo')).toEqual([])
    expect(ids('casa', 'trabajo')).toEqual([])
  })

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(ids('zzz')).toEqual([])
  })
})

describe('withoutNotebook', () => {
  const parents = (id: string): (string | null)[][] =>
    withoutNotebook(notebooks, id).map((nb) => [nb.id, nb.parentId])

  it('sube los hijos al padre del notebook borrado', () => {
    expect(parents('B')).toEqual([
      ['A', null],
      ['C', 'A'],
      ['D', null]
    ])
  })

  it('los hijos de un notebook raíz quedan en la raíz', () => {
    expect(parents('A')).toEqual([
      ['B', null],
      ['C', 'B'],
      ['D', null]
    ])
  })
})
