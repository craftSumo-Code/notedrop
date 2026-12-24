import { history, redo, undo } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import type { Transaction, TransactionSpec } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { externalChange, replaceText, textChange } from './editorText'

function editor(
  doc: string,
  cursor: number
): {
  state: () => EditorState
  dispatch: (spec: TransactionSpec) => Transaction
  run: (command: typeof undo) => void
} {
  let state = EditorState.create({ doc, selection: { anchor: cursor }, extensions: [history()] })
  const dispatch = (spec: TransactionSpec): Transaction => {
    const transaction = state.update(spec)
    state = transaction.state
    return transaction
  }
  return {
    state: () => state,
    dispatch,
    run: (command) => {
      command({
        state,
        dispatch: (transaction) => {
          state = transaction.state
        }
      })
    }
  }
}

const cursorOf = (state: EditorState): number => state.selection.main.head

describe('textChange', () => {
  it('limita el cambio a la parte distinta', () => {
    expect(textChange('uno dos tres', 'uno 2 tres')).toEqual({ from: 4, to: 7, insert: '2' })
  })

  it('no se pasa cuando el texto se repite', () => {
    expect(textChange('aa', 'aaa')).toEqual({ from: 2, to: 2, insert: 'a' })
    expect(textChange('aaa', 'aa')).toEqual({ from: 2, to: 3, insert: '' })
  })
})

describe('replaceText', () => {
  const doc = 'uno\n\ndos\n\ntres'
  const next = 'uno\n\nun párrafo nuevo\n\ntres'

  it('deja el cursor donde estaba si queda antes del cambio', () => {
    const view = editor(doc, 2)
    view.dispatch(replaceText(view.state(), next))
    expect(view.state().doc.toString()).toBe(next)
    expect(cursorOf(view.state())).toBe(2)
  })

  it('corre el cursor junto con el texto si queda después del cambio', () => {
    const view = editor(doc, doc.length - 2)
    view.dispatch(replaceText(view.state(), next))
    expect(cursorOf(view.state())).toBe(next.length - 2)
  })

  it('se puede deshacer y rehacer', () => {
    const view = editor(doc, 2)
    view.dispatch(replaceText(view.state(), next))
    view.run(undo)
    expect(view.state().doc.toString()).toBe(doc)
    view.run(redo)
    expect(view.state().doc.toString()).toBe(next)
  })

  it('se deshace aparte de lo que se venía escribiendo', () => {
    const view = editor('', 0)
    view.dispatch({ changes: { from: 0, insert: 'a' }, userEvent: 'input.type' })
    view.dispatch(replaceText(view.state(), 'ab'))
    view.run(undo)
    expect(view.state().doc.toString()).toBe('a')
  })

  it('queda marcado como cambio de afuera', () => {
    const view = editor(doc, 0)
    const transaction = view.dispatch(replaceText(view.state(), next))
    expect(transaction.annotation(externalChange)).toBe(true)
  })

  it('no cambia nada con el mismo texto, aunque llegue con saltos de Windows', () => {
    const view = editor(doc, 6)
    const transaction = view.dispatch(replaceText(view.state(), doc.replace(/\n/g, '\r\n')))
    expect(transaction.docChanged).toBe(false)
    expect(cursorOf(view.state())).toBe(6)
  })
})
