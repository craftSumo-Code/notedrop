import type { ChangeSet, Text } from '@codemirror/state'
import type { RequestPlace } from '../../../shared/types'
import { splitBlocks } from '../../../shared/blocks'
import type { Block } from '../../../shared/blocks'

/** A paragraph and the positions it takes in the text. */
export type Span = Block & { from: number; to: number }

/** Where a request stands in the text. It is empty (from === to) while it has no paragraph. */
export type Anchor = {
  from: number
  to: number
  /** Text of its paragraph the last time it had one. */
  original: string
  /** The user deleted the paragraph: the request goes with it. */
  removed: boolean
}

/** Where a request is now; without its text when that must stay as it was sent. */
export type MarkPlace = Pick<RequestPlace, 'line'> & Partial<Pick<RequestPlace, 'original'>>

/** What the editor tells about a request after an edit. */
export type MarkReport = { id: string; removed: boolean; place?: MarkPlace }

type Saved = RequestPlace & { id: string }

type Change = { fromA: number; toA: number; fromB: number; toB: number; inserted: Text }

export function spansOf(text: string): Span[] {
  let line = 1
  let offset = 0
  const lines = text.split('\n')
  return splitBlocks(text).map((block) => {
    while (line < block.line) {
      offset += lines[line - 1].length + 1
      line++
    }
    return { ...block, from: offset, to: offset + block.text.length }
  })
}

export function isAttached({ from, to }: Anchor): boolean {
  return from < to
}

export function spanOf(spans: Span[], anchor: Anchor): Span | undefined {
  return isAttached(anchor)
    ? spans.find((span) => span.to > anchor.from && span.from < anchor.to)
    : undefined
}

function on(span: Span, original = span.text): Anchor {
  return { from: span.from, to: span.to, original, removed: false }
}

function distance(span: Span, line: number): number {
  const last = span.line + span.lines.length - 1
  return Math.max(span.line - line, line - last, 0)
}

/**
 * Finds the paragraph of each saved request: the one with the same text closest to the saved line,
 * never one for two requests. Without a match, it takes the paragraph at the saved line.
 */
export function placeRequests(
  spans: Span[],
  requests: Saved[],
  claimed: Span[] = []
): Map<string, Anchor> {
  const taken = new Set(claimed.map((span) => span.from))
  const placed = new Map<string, Anchor>()
  const matches = requests
    .flatMap((request) =>
      spans.filter((span) => span.text === request.original).map((span) => ({ request, span }))
    )
    .sort(
      (a, b) =>
        Math.abs(a.span.line - a.request.line) - Math.abs(b.span.line - b.request.line) ||
        a.span.line - b.span.line
    )
  for (const { request, span } of matches) {
    if (!placed.has(request.id) && !taken.has(span.from)) {
      placed.set(request.id, on(span))
      taken.add(span.from)
    }
  }

  for (const { id, line, original } of requests) {
    if (placed.has(id)) continue
    const [nearest] = [...spans].sort((a, b) => distance(a, line) - distance(b, line))
    placed.set(id, nearest ? on(nearest, original) : { from: 0, to: 0, original, removed: false })
  }
  return placed
}

function changeList(changes: ChangeSet): Change[] {
  const list: Change[] = []
  changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    list.push({ fromA, toA, fromB, toB, inserted })
  })
  return list
}

const isBlank = (text: string): boolean => text.trim() === ''

export type Edit = {
  changes: ChangeSet
  before: Text
  after: Text
  spansBefore: Span[]
  spans: Span[]
  /** False for undo, redo, cut and drag: losing the paragraph that way keeps the request. */
  deletes: boolean
}

function attachedTo(edit: Edit, from: number, to: number): Anchor | undefined {
  if (isBlank(edit.after.sliceString(from, to))) return undefined

  const span = edit.spans.find((s) => s.to > from && s.from < to)
  return span && { ...on(span), from: Math.max(from, span.from) }
}

/**
 * Finds the text of a paragraph among everything the changes brought in, the closest one to
 * `target`. It counts even if it was dropped or pasted right against another paragraph.
 */
function broughtIn(
  edit: Edit,
  list: Change[],
  original: string,
  target: number
): Anchor | undefined {
  const closest = (a: { from: number }, b: { from: number }): number =>
    Math.abs(a.from - target) - Math.abs(b.from - target)

  const [alone] = edit.spans
    .filter((span) => span.text === original)
    .filter((span) => list.some(({ fromB, toB }) => span.from < toB && span.to > fromB))
    .sort(closest)
  if (alone) return on(alone)

  const [joined] = list
    .flatMap(({ fromB, inserted }) =>
      spansOf(inserted.toString())
        .filter((span) => span.text === original)
        .map((span) => ({ from: fromB + span.from, to: fromB + span.to }))
    )
    .sort(closest)
  return joined && attachedTo(edit, joined.from, joined.to)
}

/**
 * A request without a paragraph gets one back by bringing its text or, when the edit doesn't bring
 * it, by typing where it was.
 */
function revive(anchor: Anchor, edit: Edit, list: Change[]): Anchor {
  const pos = edit.changes.mapPos(anchor.from, -1)
  const emptyLine = isBlank(edit.before.lineAt(anchor.from).text)
  const here = emptyLine ? list.find((change) => change.fromA === anchor.from) : undefined

  return (
    broughtIn(edit, list, anchor.original, pos) ??
    (here && attachedTo(edit, here.fromB, here.toB)) ?? { ...anchor, from: pos, to: pos }
  )
}

/** Moves a request along with an edit of the text. */
export function moveAnchor(anchor: Anchor, edit: Edit): Anchor {
  const { changes, before, spansBefore } = edit
  const list = changeList(changes)
  const block = spanOf(spansBefore, anchor)
  if (!block) return revive(anchor, edit, list)

  const gone = (): Anchor => {
    const pos = changes.mapPos(anchor.from, -1)
    return { from: pos, to: pos, original: anchor.original, removed: edit.deletes }
  }

  const covering = list.find((c) => c.fromA <= block.from && c.toA >= block.to)
  if (covering) {
    const target = covering.fromB + block.from - covering.fromA
    const moved = broughtIn(edit, list, anchor.original, target)
    if (moved) return moved
    // Writing over the paragraph keeps the request; writing over more than that deletes it
    const onlyIt =
      isBlank(before.sliceString(covering.fromA, block.from)) &&
      isBlank(before.sliceString(block.to, covering.toA))
    return (onlyIt && attachedTo(edit, covering.fromB, covering.toB)) || gone()
  }

  // What is written right before it stays out, so that splitting it off leaves the mark with its text
  return (
    attachedTo(edit, changes.mapPos(anchor.from, 1), changes.mapPos(anchor.to, 1)) ??
    attachedTo(edit, changes.mapPos(block.from, -1), changes.mapPos(block.to, 1)) ??
    gone()
  )
}
