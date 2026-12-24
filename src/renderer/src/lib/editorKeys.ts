import { deleteCharBackwardStrict } from '@codemirror/commands'
import { EditorSelection } from '@codemirror/state'
import type { Command, KeyBinding } from '@codemirror/view'

/** Goes to column 0 (or the wrap point) without stopping after the indentation. */
function toLineStart(extend: boolean): Command {
  return (view) => {
    const { main } = view.state.selection
    const start = view.moveToLineBoundary(main, false)
    const range = extend
      ? EditorSelection.range(main.anchor, start.head, undefined, undefined, start.assoc)
      : start
    view.dispatch({
      selection: EditorSelection.create([range]),
      scrollIntoView: true,
      userEvent: 'select'
    })
    return true
  }
}

const lineStart = { run: toLineStart(false), shift: toLineStart(true), preventDefault: true }

/** Keys that behave as in a textarea. They must come before `standardKeymap`. */
export const textareaKeymap: KeyBinding[] = [
  { key: 'Home', ...lineStart },
  { mac: 'Cmd-ArrowLeft', ...lineStart },
  {
    key: 'Backspace',
    run: deleteCharBackwardStrict,
    shift: deleteCharBackwardStrict,
    preventDefault: true
  },
  { mac: 'Ctrl-h', run: deleteCharBackwardStrict, preventDefault: true }
]
