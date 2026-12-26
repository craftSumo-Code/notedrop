/** Range of `current` to replace with `insert` so it becomes `next`. */
export type TextChange = { from: number; to: number; insert: string }

/** Replaced ranges and the caret before each edit, to restore it on undo. */
const edits = new WeakMap<HTMLTextAreaElement, { from: number; to: number; caret: number }[]>()

/** Smallest single change that turns `current` into `next`, starting at `limit` at the latest. */
export function textChange(current: string, next: string, limit: number): TextChange {
  const max = Math.min(current.length, next.length)
  let from = 0
  while (from < Math.min(max, limit) && current[from] === next[from]) from++
  let end = 0
  while (end < max - from && current[current.length - 1 - end] === next[next.length - 1 - end]) {
    end++
  }
  return { from, to: current.length - end, insert: next.slice(from, next.length - end) }
}

/**
 * Replaces the text of a focused textarea as one step of its native undo history, which setting
 * `value` would leave out of sync. Fires the usual "input" event.
 */
export function editTextarea(
  textarea: HTMLTextAreaElement,
  next: { text: string; caret: number }
): void {
  const caret = textarea.selectionStart
  const { from, to, insert } = textChange(textarea.value, next.text, caret)
  edits.set(textarea, [...(edits.get(textarea) ?? []), { from, to, caret }])
  textarea.setSelectionRange(from, to)
  // Deprecated, but the only way to edit a textarea that Ctrl+Z understands
  document.execCommand(insert === '' ? 'delete' : 'insertText', false, insert)
  textarea.setSelectionRange(next.caret, next.caret)
}

/**
 * Undoing one of these edits leaves the replaced text selected, so the next key would overwrite
 * it. Call it on "historyUndo" to put the caret back where it was before the edit.
 */
export function restoreCaret(textarea: HTMLTextAreaElement): void {
  const { selectionStart: from, selectionEnd: to } = textarea
  if (from === to) return
  const edit = edits.get(textarea)?.findLast((e) => e.from === from && e.to === to)
  if (edit) textarea.setSelectionRange(edit.caret, edit.caret)
}
