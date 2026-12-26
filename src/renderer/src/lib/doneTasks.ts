import { StateField } from '@codemirror/state'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { findTasks } from './tasks'

const doneTask = Decoration.mark({ class: 'cm-done-task' })

// What goes before the text: up to the checkbox on the first line, and the indent on the rest
const CHECKBOX = /^.*?\[[xX]\]\s+/
const INDENT = /^[\s>]*/

function draw({ doc }: EditorState): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const { done, firstLine, lastLine } of findTasks(doc.toString())) {
    if (!done) continue
    for (let number = firstLine; number <= lastLine; number++) {
      const line = doc.line(number + 1)
      const prefix = (number === firstLine ? CHECKBOX : INDENT).exec(line.text)
      const from = line.from + (prefix?.[0].length ?? 0)
      const to = line.from + line.text.trimEnd().length
      if (from < to) ranges.push(doneTask.range(from, to))
    }
  }
  return Decoration.set(ranges)
}

/** Strikes through the text of the completed tasks. It only changes how they look. */
export const doneTasks = StateField.define<DecorationSet>({
  create: draw,
  update: (decorations, tr) => (tr.docChanged ? draw(tr.state) : decorations),
  provide: (field) => EditorView.decorations.from(field)
})
