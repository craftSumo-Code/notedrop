import { ChangeSet, Transaction } from '@codemirror/state'
import type { ChangeDesc, Text, TransactionSpec } from '@codemirror/state'
import { externalChange, textChange } from './editorText'
import { spansOf } from './requestMarks'
import type { Span } from './requestMarks'

type Replacement = { from: number; to: number; inserted: string }

/** The stretch of text before, between or after the locked paragraphs. */
type Gap = { from: number; to: number; hasPrev: boolean; hasNext: boolean }

/** Where a locked paragraph ended up: the same text, starting or ending where it should. */
export function survivor(locked: Span, changes: ChangeDesc, spans: Span[]): Span | undefined {
  const from = changes.mapPos(locked.from, 1)
  const to = changes.mapPos(locked.to, -1)
  const same = spans.filter((span) => span.text === locked.text)
  return same.find((span) => span.from === from) ?? same.find((span) => span.to === to)
}

function replacements(changes: ChangeSet): Replacement[] {
  const list: Replacement[] = []
  changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    list.push({ from, to, inserted: inserted.toString() })
  })
  return list
}

function keeps(changes: ChangeSet, after: Text, locked: Span[]): boolean {
  const spans = spansOf(after.toString())
  const list = replacements(changes)
  return locked.every(
    (paragraph) =>
      !list.some(({ from, to }) => from <= paragraph.from && to >= paragraph.to) &&
      survivor(paragraph, changes, spans) !== undefined
  )
}

/** A bare line break right after a locked paragraph. At the end of the note it is allowed. */
function breaksAfter(tr: Transaction, locked: Span[]): boolean {
  return replacements(tr.changes).some(
    ({ from, to, inserted }) =>
      from === to &&
      inserted.includes('\n') &&
      inserted.trim() === '' &&
      locked.some((paragraph) => paragraph.to === from && from < tr.startState.doc.length)
  )
}

function gapsAround(locked: Span[], length: number): Gap[] {
  return Array.from({ length: locked.length + 1 }, (_, i) => ({
    from: i > 0 ? locked[i - 1].to : 0,
    to: i < locked.length ? locked[i].from : length,
    hasPrev: i > 0,
    hasNext: i < locked.length
  }))
}

/**
 * Turns a deletion that takes in locked paragraphs into one of everything else: each of them stays,
 * apart from its neighbours, and what was typed or pasted goes where the selection started.
 */
function sweep(tr: Transaction, locked: Span[]): TransactionSpec | null {
  const list = replacements(tr.changes)
  if (list.length !== 1) return null

  const [{ from, to, inserted }] = list
  const { doc } = tr.startState
  if (from === to || !locked.some((p) => from < p.to && to > p.from)) return null

  const gaps = gapsAround(locked, doc.length)
  const takesText = gaps.some(
    (gap) => doc.sliceString(Math.max(from, gap.from), Math.min(to, gap.to)).trim() !== ''
  )
  // Deleting only inside the locked ones, or their line breaks, is not a sweep
  if (!takesText && !(from === 0 && to === doc.length)) return null

  const changes: { from: number; to: number; insert: string }[] = []
  let cursor: number | undefined
  let shift = 0
  let placed = false
  for (const gap of gaps) {
    const start = Math.max(from, gap.from)
    const end = Math.min(to, gap.to)
    if (start > end) continue
    const typed = placed ? '' : inserted
    placed = true
    if (start === end && !typed) continue

    const left = doc.sliceString(gap.from, start)
    let content = left + typed + doc.sliceString(end, gap.to)
    let before = ''
    let after = ''
    const blank = content.trim() === ''
    if (blank) {
      content = gap.hasPrev && gap.hasNext ? '\n\n' : ''
    } else {
      if (gap.hasPrev) before = '\n'.repeat(Math.max(0, 2 - /^\n*/.exec(content)![0].length))
      if (gap.hasNext) after = '\n'.repeat(Math.max(0, 2 - /\n*$/.exec(content)![0].length))
    }
    const next = before + content + after
    cursor ??= gap.from + shift + (blank ? 0 : before.length + left.length + typed.length)
    shift += next.length - (gap.to - gap.from)

    const change = textChange(doc.sliceString(gap.from, gap.to), next)
    changes.push({ ...change, from: gap.from + change.from, to: gap.from + change.to })
  }

  const set = ChangeSet.of(changes, doc.length)
  const result = set.apply(doc)
  if (result.eq(doc) || !keeps(set, result, locked)) return null

  return {
    changes: set,
    selection: { anchor: cursor ?? 0 },
    scrollIntoView: true,
    userEvent: tr.annotation(Transaction.userEvent)
  }
}

/**
 * What is left of a transaction that must not touch the locked paragraphs, given in order: all of
 * it, only what falls outside them or nothing. A text that comes from outside goes through.
 */
export function guardLocked(tr: Transaction, locked: Span[]): Transaction | TransactionSpec {
  if (!tr.docChanged || locked.length === 0 || tr.annotation(externalChange)) return tr
  if (!breaksAfter(tr, locked) && keeps(tr.changes, tr.newDoc, locked)) return tr

  // Dragging a locked paragraph away is rejected as a whole
  return (!tr.isUserEvent('move') && sweep(tr, locked)) || { changes: [] }
}
