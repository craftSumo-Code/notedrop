import { EditorSelection, EditorState } from '@codemirror/state'
import type { TransactionSpec } from '@codemirror/state'
import type { Command, EditorView } from '@codemirror/view'
import { describe, expect, it } from 'vitest'
import { textareaKeymap } from './editorKeys'

function press(
  command: Command | undefined,
  doc: string,
  anchor: number
): { doc: string; anchor: number; head: number } {
  let state = EditorState.create({ doc, selection: { anchor } })
  const view = {
    get state() {
      return state
    },
    moveToLineBoundary: (range: { head: number }) =>
      EditorSelection.cursor(state.doc.lineAt(range.head).from, 1),
    dispatch: (spec: TransactionSpec) => {
      state = state.update(spec).state
    }
  }
  command!(view as unknown as EditorView)
  const { main } = state.selection
  return { doc: state.doc.toString(), anchor: main.anchor, head: main.head }
}

const binding = (name: string): (typeof textareaKeymap)[number] =>
  textareaKeymap.find((b) => b.key === name || b.mac === name)!

describe.each(['Backspace', 'Ctrl-h'])('%s en el sangrado', (name) => {
  it('borra un solo espacio antes del texto', () => {
    expect(press(binding(name).run, '    x', 4).doc).toBe('   x')
  })

  it('borra un solo espacio en una línea de puros espacios', () => {
    expect(press(binding(name).run, 'a\n    ', 6).doc).toBe('a\n   ')
  })
})

describe('Shift+Backspace', () => {
  it('borra un solo espacio', () => {
    expect(press(binding('Backspace').shift, '    ', 4).doc).toBe('   ')
  })
})

describe.each(['Home', 'Cmd-ArrowLeft'])('%s en una línea sangrada', (name) => {
  const doc = 'uno\n    - item'

  it('lleva el cursor a la columna 0', () => {
    expect(press(binding(name).run, doc, doc.length)).toEqual({ doc, anchor: 4, head: 4 })
  })

  it('con Shift selecciona hasta la columna 0', () => {
    expect(press(binding(name).shift, doc, doc.length)).toEqual({
      doc,
      anchor: doc.length,
      head: 4
    })
  })
})
