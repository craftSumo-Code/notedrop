import { describe, expect, it } from 'vitest'
import { findTemplate } from '../../../shared/notebookTemplates'
import type { Note, NoteStatus } from '../../../shared/types'
import { cardsIn, moveTargets, parseBoards, templateParts } from './board'

const note = (id: string, status: NoteStatus, updatedAt: number): Note => ({
  id,
  title: id,
  body: '',
  notebookId: 'nb',
  notebook: 'Tareas',
  tags: [],
  favorite: false,
  status,
  deletedAt: null,
  createdAt: 0,
  updatedAt
})

describe('cardsIn', () => {
  it('deja las del estado, con la última que cambió arriba', () => {
    const notes = [note('a', 'active', 1), note('b', 'none', 3), note('c', 'active', 2)]
    expect(cardsIn(notes, 'active').map((n) => n.id)).toEqual(['c', 'a'])
    expect(cardsIn(notes, 'onHold')).toEqual([])
  })
})

describe('moveTargets', () => {
  it('ofrece las otras columnas y descartar', () => {
    expect(moveTargets('active').map((target) => target.label)).toEqual([
      'Por hacer',
      'En espera',
      'Completada',
      'Descartada'
    ])
  })
})

describe('templateParts', () => {
  it('nombra los notebooks, o las columnas si es un tablero', () => {
    expect(templateParts(findTemplate('product-development')!)).toContain('Features')
    expect(templateParts(findTemplate('project-tasks')!)).toEqual([
      'Por hacer',
      'Activa',
      'En espera',
      'Completada'
    ])
  })
})

describe('parseBoards', () => {
  it('lee los ids guardados', () => {
    expect(parseBoards('["a","b"]')).toEqual(['a', 'b'])
  })

  it.each([null, '', '{}', '[1]', 'x'])('con %j no hay ninguno', (value) => {
    expect(parseBoards(value)).toEqual([])
  })
})
