import { describe, expect, it } from 'vitest'
import type { Note } from '../../../shared/types'
import { countNotes } from './counts'

type Options = { favorite?: boolean; deleted?: boolean; status?: Note['status'] }

function note(id: string, notebookId: string, tagIds: string[], options: Options = {}): Note {
  return {
    id,
    title: id,
    body: '',
    notebookId,
    notebook: notebookId,
    tags: tagIds.map((tagId) => ({ id: tagId, name: tagId })),
    favorite: options.favorite ?? false,
    status: options.status ?? 'none',
    deletedAt: options.deleted ? 1 : null,
    createdAt: 0,
    updatedAt: 0
  }
}

describe('countNotes', () => {
  it('sin notas cuenta cero en todas, favoritas y papelera', () => {
    expect(countNotes([])).toEqual({ all: 0, favorites: 0, trash: 0 })
  })

  it('cuenta las notas por vista, notebook y etiqueta', () => {
    const notes = [
      note('a', 'nb1', ['t1'], { favorite: true }),
      note('b', 'nb1', ['t1', 't2']),
      note('c', 'nb2', [])
    ]
    const expected = { all: 3, favorites: 1, trash: 0, nb1: 2, nb2: 1, t1: 2, t2: 1 }

    expect(countNotes(notes)).toEqual(expected)
  })

  it('las notas de la papelera solo cuentan en papelera', () => {
    const notes = [
      note('a', 'nb1', ['t1'], { favorite: true }),
      note('b', 'nb2', ['t1'], { favorite: true, deleted: true }),
      note('c', 'nb3', ['t2'], { deleted: true })
    ]
    const expected = { all: 1, favorites: 1, trash: 2, nb1: 1, t1: 1 }

    expect(countNotes(notes)).toEqual(expected)
  })

  it('cuenta las notas por estado, sin contar las que no tienen ni las borradas', () => {
    const counts = countNotes([
      note('a', 'nb1', [], { status: 'active' }),
      note('b', 'nb1', [], { status: 'active' }),
      note('c', 'nb1', [], { status: 'completed' }),
      note('d', 'nb1', []),
      note('e', 'nb1', [], { status: 'dropped', deleted: true })
    ])
    expect(counts['status:active']).toBe(2)
    expect(counts['status:completed']).toBe(1)
    expect(counts['status:none']).toBeUndefined()
    expect(counts['status:dropped']).toBeUndefined()
  })
})
