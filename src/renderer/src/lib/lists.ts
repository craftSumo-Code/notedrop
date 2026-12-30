export type ListEdit = { text: string; caret: number }

// indent, number + delimiter, bullet, separator
export const ITEM = /^([ \t]*)(?:(\d+)([.)])|([-*+]))([ \t]+)/
// The checkbox of a task, at the start of its item
const CHECKBOX = /^\[[ xX]\](?:[ \t]+|$)/

function renumber(lines: string[], indent: string, from: number): string[] {
  let next = from
  const out = [...lines]
  for (let i = 0; i < out.length; i++) {
    const line = out[i]
    if (line.trim() === '') break
    const lineIndent = /^[ \t]*/.exec(line)![0]
    if (lineIndent.length > indent.length) continue
    if (lineIndent.length < indent.length) break
    const item = ITEM.exec(line)
    if (!item || item[2] === undefined) break
    out[i] = line.replace(/^([ \t]*)\d+/, `$1${next++}`)
  }
  return out
}

/**
 * Enter inside a list item ("1. x", "- x"): continues the list with the next
 * marker, renumbering the following items of the same level. On an empty item
 * it removes the marker instead. After a task comes another one, unchecked. Returns
 * null when the caret is not in a list item (or sits inside its marker), so
 * the default Enter applies.
 */
export function continueList(text: string, caret: number): ListEdit | null {
  const lineStart = text.slice(0, caret).lastIndexOf('\n') + 1
  const nl = text.indexOf('\n', caret)
  const lineEnd = nl === -1 ? text.length : nl
  const line = text.slice(lineStart, lineEnd)

  const item = ITEM.exec(line)
  if (!item || caret - lineStart < item[0].length) return null

  // Before its checkbox, a task is split as any other item
  const checkbox = CHECKBOX.exec(line.slice(item[0].length))?.[0] ?? ''
  const prefix = item[0].length + checkbox.length
  const isTask = checkbox !== '' && caret - lineStart >= prefix

  if (line.slice(isTask ? prefix : item[0].length).trim() === '') {
    return { text: text.slice(0, lineStart) + text.slice(lineEnd), caret: lineStart }
  }

  const [, indent, num, delimiter, bullet, separator] = item
  const ordered = num !== undefined
  const nextNumber = ordered ? Number(num) + 1 : 0
  const marker = ordered ? `${nextNumber}${delimiter}` : bullet
  const insert = `\n${indent}${marker}${separator}${isTask ? '[ ] ' : ''}`

  let rest = text.slice(lineEnd)
  if (ordered) {
    const [first, ...lines] = rest.split('\n')
    rest = [first, ...renumber(lines, indent, nextNumber + 1)].join('\n')
  }

  return {
    text: text.slice(0, caret) + insert + text.slice(caret, lineEnd) + rest,
    caret: caret + insert.length
  }
}
