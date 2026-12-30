import { blockAt } from '../../../shared/blocks'
import type { AgentRequest } from '../../../shared/types'
import { placeRequests, spanOf, spansOf } from './requestMarks'
import type { MarkReport } from './requestMarks'

/** Where a list item starts in the Markdown. Both count from 1. */
export type TaskPlace = { line: number; column: number }

type PlacedRequest = Pick<AgentRequest, 'id' | 'line' | 'original' | 'status'>

// The checkbox can be on the line after the marker, behind the prefix of a quote
const CHECKBOX = /^\s*(?:[-*+]|\d{1,9}[.)])[\s>]+\[([ \t\nxX])\]/

const normalize = (text: string): string => text.replace(/\r\n?/g, '\n')

/** Position of what goes between the brackets of a task; null if there is no task there. */
function findMark(text: string, { line, column }: TaskPlace): number | null {
  let start = 0
  for (let number = 1; number < line; number++) {
    const end = text.indexOf('\n', start)
    if (end === -1) return null
    start = end + 1
  }
  start += column - 1
  const found = CHECKBOX.exec(text.slice(start))
  return found && start + found[0].length - 2
}

/** Whether the checkbox of a list item can be found, to change it. */
export function isTask(text: string, place: TaskPlace): boolean {
  return findMark(normalize(text), place) !== null
}

/** The text with that task checked or unchecked, and the same text if there is no task there. */
export function setTask(text: string, place: TaskPlace, done: boolean): string {
  const normalized = normalize(text)
  const mark = findMark(normalized, place)
  if (mark === null) return text
  return normalized.slice(0, mark) + (done ? 'x' : ' ') + normalized.slice(mark + 1)
}

/** Tells the lines (from 1) of the paragraphs with a sent request, which can't be changed. */
export function lockedLines(text: string, requests: PlacedRequest[]): (line: number) => boolean {
  const sent = requests.filter(({ status }) => status === 'working' || status === 'review')
  if (sent.length === 0) return () => false

  const spans = spansOf(normalize(text))
  const anchors = placeRequests(spans, sent)
  const locked = sent.flatMap(({ id, original }) => {
    const span = spanOf(spans, anchors.get(id)!)
    return span?.text === original ? [span] : []
  })
  return (line) => blockAt(locked, line) !== undefined
}

/**
 * The drafts of the paragraph where a task changed, with its new text. The editor does this on its
 * own; it is for a change made while it is not on screen.
 */
export function draftsAfterTask(
  before: string,
  after: string,
  { line }: TaskPlace,
  requests: PlacedRequest[]
): MarkReport[] {
  const spans = spansOf(normalize(before))
  const anchors = placeRequests(spans, requests)
  const changed = blockAt(spans, line)
  const next = blockAt(spansOf(after), line)
  if (!changed || !next) return []

  return requests
    .filter(({ id, status }) => status === 'draft' && spanOf(spans, anchors.get(id)!) === changed)
    .map(({ id }) => ({
      id,
      removed: false,
      place: { line: next.line, original: next.text }
    }))
}
