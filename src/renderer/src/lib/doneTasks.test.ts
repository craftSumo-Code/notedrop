import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { doneTasks } from './doneTasks'

function open(...lines: string[]): EditorState {
  return EditorState.create({ doc: lines.join('\n'), extensions: [doneTasks] })
}

function struck(state: EditorState): string[] {
  const texts: string[] = []
  state.field(doneTasks).between(0, state.doc.length, (from, to) => {
    texts.push(state.sliceDoc(from, to))
  })
  return texts
}

describe('doneTasks', () => {
  it('tacha el texto de las completadas, con [x] y [X], sin el marcador', () => {
    expect(struck(open('- [x] uno', '- [ ] dos', '2. [X] tres  ', '', 'x'))).toEqual([
      'uno',
      'tres'
    ])
    expect(struck(open('> - [x] cita', '- - [x]\tcon tab'))).toEqual(['cita', 'con tab'])
    expect(struck(open('- [x] [x] y [a](b)'))).toEqual(['[x] y [a](b)'])
  })

  it('no tacha dentro de un bloque de código', () => {
    expect(struck(open('```', '- [x] a', '```', '', '    - [x] b', '', '- [x] c'))).toEqual(['c'])
  })

  it('tacha el texto que sigue en otra línea, sin su sangría', () => {
    expect(struck(open('> - [x] uno', '>   sigue', '', '- dos'))).toEqual(['uno', 'sigue'])
  })

  it('se actualiza al marcar y desmarcar, sin tocar el texto', () => {
    let state = open('- [ ] uno')
    expect(struck(state)).toEqual([])
    state = state.update({ changes: { from: 3, to: 4, insert: 'x' } }).state
    expect(struck(state)).toEqual(['uno'])
    expect(state.doc.toString()).toBe('- [x] uno')
    state = state.update({ changes: { from: 3, to: 4, insert: ' ' } }).state
    expect(struck(state)).toEqual([])
    expect(state.doc.toString()).toBe('- [ ] uno')
  })

  it('al abrir un bloque de código arriba, deja de tachar lo que queda adentro', () => {
    const state = open('', '- [x] uno')
    expect(struck(state)).toEqual(['uno'])
    expect(struck(state.update({ changes: { from: 0, insert: '```' } }).state)).toEqual([])
  })
})
