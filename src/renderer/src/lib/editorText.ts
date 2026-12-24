import { isolateHistory } from '@codemirror/commands'
import { Annotation } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'

/** Marks a text that comes from outside the editor, so it is not reported back as an edit. */
export const externalChange = Annotation.define<boolean>()

/** Smallest single change that turns `current` into `next`, so positions outside it stay put. */
export function textChange(
  current: string,
  next: string
): { from: number; to: number; insert: string } {
  const max = Math.min(current.length, next.length)
  let start = 0
  while (start < max && current[start] === next[start]) start++
  let end = 0
  while (end < max - start && current[current.length - 1 - end] === next[next.length - 1 - end]) {
    end++
  }
  return { from: start, to: current.length - end, insert: next.slice(start, next.length - end) }
}

/** Transaction that swaps in a text from outside as its own undo step. */
export function replaceText(state: EditorState, text: string): TransactionSpec {
  return {
    changes: textChange(state.doc.toString(), text.replace(/\r\n?/g, '\n')),
    annotations: [externalChange.of(true), isolateHistory.of('full')]
  }
}
