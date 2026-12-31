import { describe, expect, it } from 'vitest'
import { back, forward, push, replaceCurrent, replaceView, startHistory } from './history'

const all = (): boolean => true
const a = { view: 'all', noteId: 'a' }
const b = { view: 'all', noteId: 'b' }
const c = { view: 'nb1', noteId: 'c' }

describe('history', () => {
  it('no agrega la misma entrada dos veces seguidas', () => {
    expect(push(startHistory(a), a).entries).toEqual([a])
  })

  it('vuelve atrás y adelante', () => {
    const h = push(push(startHistory(a), b), c)
    const prev = back(h, all)
    expect(prev?.entry).toEqual(b)
    expect(back(prev!.history, all)?.entry).toEqual(a)
    expect(forward(prev!.history, all)?.entry).toEqual(c)
  })

  it('no hay atrás al inicio ni adelante al final', () => {
    const h = push(startHistory(a), b)
    expect(forward(h, all)).toBeNull()
    expect(back(startHistory(a), all)).toBeNull()
  })

  it('navegar después de volver descarta el futuro', () => {
    const h = push(push(startHistory(a), b), c)
    const prev = back(h, all)!.history
    const next = push(prev, a)
    expect(next.entries).toEqual([a, b, a])
    expect(forward(next, all)).toBeNull()
  })

  it('saltea notas que ya no existen', () => {
    const h = push(push(startHistory(a), b), c)
    expect(back(h, (id) => id !== 'b')?.entry).toEqual(a)
  })

  it('recorre las vistas de agentes, que no tienen nota', () => {
    const drafts = { view: 'agents:drafts', noteId: null }
    const working = { view: 'agents:working', noteId: null }
    const exists = (id: string | null): boolean => id === null || id !== 'b'
    const h = push(push(push(startHistory(a), b), drafts), working)

    expect(push(h, working)).toBe(h)
    const prev = back(h, exists)
    expect(prev?.entry).toEqual(drafts)
    expect(back(prev!.history, exists)?.entry).toEqual(a)
    expect(forward(prev!.history, exists)?.entry).toEqual(working)
  })
})

describe('replaceCurrent', () => {
  it('cambia la entrada actual y descarta el futuro', () => {
    const h = back(push(push(startHistory(a), b), c), all)!.history
    expect(replaceCurrent(h, c)).toEqual({ entries: [a, c], index: 1 })
  })

  it('no repite la anterior', () => {
    expect(replaceCurrent(push(startHistory(a), b), a)).toEqual({ entries: [a], index: 0 })
  })

  it('con una sola entrada, la cambia', () => {
    expect(replaceCurrent(startHistory(a), b)).toEqual({ entries: [b], index: 0 })
  })
})

describe('replaceView', () => {
  it('cambia la vista borrada en todas las entradas', () => {
    const h = push(push(startHistory(a), c), b)
    expect(replaceView(h, 'nb1', 'all')).toEqual({
      entries: [a, { view: 'all', noteId: 'c' }, b],
      index: 2
    })
  })

  it('junta las entradas que quedan repetidas y mantiene la posición', () => {
    const h = push(push(startHistory(a), { view: 'nb1', noteId: 'a' }), b)
    expect(replaceView(h, 'nb1', 'all')).toEqual({ entries: [a, b], index: 1 })
    expect(replaceView(back(h, all)!.history, 'nb1', 'all')).toEqual({ entries: [a, b], index: 0 })
  })
})
