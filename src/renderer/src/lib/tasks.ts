import { ITEM } from './lists'

export type TaskCount = { done: number; total: number }

/** indent is null for a block quote, and the content column for a list item. */
type Container = { indent: number | null }

const QUOTE = /^ {0,3}> ?/
const FENCE = /^ {0,3}(?:(`{3,})[^`]*|(~{3,}).*)$/
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,}) *$/
const HEADING = /^ {0,3}#{1,6}(?: |$)/
const THEMATIC_BREAK = /^ {0,3}([-*_])(?: *\1){2,} *$/
const TASK = /^\[([ xX])\] +\S/

function expandTabs(line: string): string {
  let out = ''
  for (const char of line) {
    out += char === '\t' ? ' '.repeat(4 - (out.length % 4)) : char
  }
  return out
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length
}

function matchContainers(line: string, containers: Container[]): { depth: number; rest: string } {
  let rest = line
  let depth = 0
  for (const { indent } of containers) {
    if (indent === null) {
      const quote = QUOTE.exec(rest)
      if (!quote) break
      rest = rest.slice(quote[0].length)
    } else if (rest.trim() !== '') {
      if (indentOf(rest) < indent) break
      rest = rest.slice(indent)
    }
    depth++
  }
  return { depth, rest }
}

function startsBlock(line: string): boolean {
  if (indentOf(line) >= 4) return false
  return [QUOTE, FENCE, HEADING, THEMATIC_BREAK, ITEM].some((pattern) => pattern.test(line))
}

/**
 * Counts GFM task list items ("- [ ] x", "1. [x] y"), skipping code blocks.
 * A marker with no text after it is not a task.
 */
export function countTasks(body: string): TaskCount {
  const count = { done: 0, total: 0 }
  let containers: Container[] = []
  let fence: { marker: string; depth: number } | null = null
  let paragraph = false

  for (const line of body.split(/\r\n?|\n/)) {
    const matched = matchContainers(expandTabs(line), containers)
    let rest = matched.rest

    if (matched.depth < containers.length) {
      // Lazy continuation: the paragraph goes on without its containers' prefix
      if (paragraph && rest.trim() !== '' && !startsBlock(rest)) continue
      containers = containers.slice(0, matched.depth)
      paragraph = false
      if (fence && fence.depth > matched.depth) fence = null
    }

    if (fence) {
      const closing = CLOSING_FENCE.exec(rest)
      if (closing && closing[1].startsWith(fence.marker)) fence = null
      continue
    }

    while (indentOf(rest) < 4 && !THEMATIC_BREAK.test(rest)) {
      const quote = QUOTE.exec(rest)
      if (quote) {
        containers.push({ indent: null })
        rest = rest.slice(quote[0].length)
        paragraph = false
        continue
      }

      const item = ITEM.exec(rest)
      if (!item) break
      const [prefix, , num, , , separator] = item
      const content = rest.slice(prefix.length)
      // Only a bullet or a "1." with text can cut a paragraph in two
      if (paragraph && (content === '' || (num !== undefined && Number(num) !== 1))) break

      // With 5+ spaces the content is an indented code block, one space after the marker
      const extra = content === '' || separator.length > 4 ? separator.length - 1 : 0
      const column = prefix.length - extra
      containers.push({ indent: column })
      rest = rest.slice(column)
      paragraph = false

      const task = TASK.exec(rest)
      if (task) {
        count.total++
        if (task[1] !== ' ') count.done++
      }
    }

    const opening = FENCE.exec(rest)
    if (opening) {
      fence = { marker: opening[1] ?? opening[2], depth: containers.length }
      paragraph = false
    } else if (rest.trim() === '' || HEADING.test(rest) || THEMATIC_BREAK.test(rest)) {
      paragraph = false
    } else if (indentOf(rest) < 4) {
      paragraph = true
    }
  }

  return count
}
