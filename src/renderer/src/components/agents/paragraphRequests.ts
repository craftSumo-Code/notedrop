import { invertedEffects, isolateHistory } from '@codemirror/commands'
import { EditorState, StateEffect, StateField } from '@codemirror/state'
import type { Extension, Range, Transaction } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { AgentRequest } from '../../../../shared/types'
import { blockAt } from '../../../../shared/blocks'
import { externalChange } from '../../lib/editorText'
import { lineOffsets } from '../../lib/lineNumbers'
import { guardLocked, survivor } from '../../lib/paragraphLock'
import { isAttached, moveAnchor, placeRequests, spanOf, spansOf } from '../../lib/requestMarks'
import type { Anchor, MarkReport, Span } from '../../lib/requestMarks'

export type NoteRequest = Pick<
  AgentRequest,
  'id' | 'line' | 'original' | 'result' | 'prompt' | 'status' | 'error' | 'agentName' | 'startedAt'
>

export type OpenBox = {
  /** Position in the paragraph it was opened on. */
  pos: number
  /** Id of the request being edited; null to ask for a new one. */
  editing: string | null
  /** What the box that asks for a new text starts with; null in the ones about a paragraph. */
  idea: string | null
  /** The idea already in the note, when saving it failed: trying again replaces it. */
  placed?: string
  /** Where React draws the box. It outlives the editor's redraws, so the typed text does too. */
  host: HTMLElement
}

/** A draft as it shows under its paragraph. */
export type DraftRow = {
  id: string
  prompt: string
  /** Why it couldn't be answered the last time. */
  error: string | null
  number: number
  /** Where React draws the row. */
  host: HTMLElement
}

/** A sent request as it shows under the paragraph it keeps locked. */
export type LockedRow = Pick<
  NoteRequest,
  'id' | 'prompt' | 'result' | 'agentName' | 'startedAt'
> & {
  status: 'working' | 'review'
  host: HTMLElement
}

type PlacedRow = (DraftRow | LockedRow) & { span: Span }

type Config = {
  /** False for a note in the trash. */
  enabled: boolean
  /** Pending requests of the note. */
  items: NoteRequest[]
}

type Mark = Anchor & { host: HTMLElement }

type RequestsState = Config & {
  spans: Span[]
  /** Measured height of each row, by id of its request. */
  heights: ReadonlyMap<string, number>
  marks: ReadonlyMap<string, Mark>
  open: OpenBox | null
}

type Spot = { from: number; top: number; left: number }

// Offset of the padlock from the text, taken from the design
const LOCK_LEFT = -52

// The "+" fits between the line numbers and the text
const BUTTON_SIZE = 16
const BUTTON_GAP = 2

// Height of a row before it is measured
const ROW_HEIGHT = 34

// Padding of a highlighted paragraph above its text, as in main.css
const HIGHLIGHT_PADDING = 6

/** A sent request keeps its paragraph locked until it is accepted, discarded or stopped. */
function locks(status: NoteRequest['status']): status is LockedRow['status'] {
  return status === 'working' || status === 'review'
}

export const configureRequests = StateEffect.define<Config>()
export const closeBox = StateEffect.define<null>()
const openBox = StateEffect.define<OpenBox>()
const setHeights = StateEffect.define<ReadonlyMap<string, number>>()

// Undo and redo put each request back exactly where it was
const restoreMarks = StateEffect.define<[string, Anchor][]>({
  map: (anchors, changes) =>
    anchors.map(([id, anchor]) => [
      id,
      { ...anchor, from: changes.mapPos(anchor.from), to: changes.mapPos(anchor.to) }
    ])
})

function blockOf(state: EditorState, spans: Span[], pos: number): Span | undefined {
  return blockAt(spans, state.doc.lineAt(pos).number) as Span | undefined
}

function spanOfOpen(state: EditorState, { spans, marks, open }: RequestsState): Span | undefined {
  if (!open || open.idea !== null) return undefined
  if (open.editing === null) return blockOf(state, spans, open.pos)

  const mark = marks.get(open.editing)
  return mark && spanOf(spans, mark)
}

/** The selected text of each paragraph that can still be asked about, in order. */
export function selectedTexts(state: EditorState): { from: number; to: number }[] {
  const value = state.field(requestsField)
  const { from, to } = state.selection.main
  if (!value.enabled || from === to) return []

  return value.spans.flatMap((span) => {
    const start = Math.max(from, span.from)
    const end = Math.min(to, span.to)
    const asks = start < end && state.sliceDoc(start, end).trim() && !isTaken(value, span)
    return asks ? [{ from: start, to: end }] : []
  })
}

function isTaken({ spans, marks }: RequestsState, span: Span): boolean {
  return [...marks.values()].some((mark) => spanOf(spans, mark) === span)
}

function moveMarks(value: RequestsState, tr: Transaction, spans: Span[]): Map<string, Mark> {
  const edit = {
    changes: tr.changes,
    before: tr.startState.doc,
    after: tr.state.doc,
    spansBefore: value.spans,
    spans,
    deletes:
      !tr.isUserEvent('undo') &&
      !tr.isUserEvent('redo') &&
      !tr.isUserEvent('delete.cut') &&
      !tr.isUserEvent('move') &&
      !tr.annotation(externalChange)
  }
  const locked = new Set(value.items.filter((item) => locks(item.status)).map((item) => item.id))
  return new Map(
    [...value.marks].map(([id, mark]) => {
      const span = locked.has(id) ? spanOf(value.spans, mark) : undefined
      const kept = span && survivor(span, tr.changes, spans)
      const anchor = kept
        ? { from: kept.from, to: kept.to, original: kept.text, removed: false }
        : moveAnchor(mark, edit)
      return [id, { ...anchor, host: mark.host }]
    })
  )
}

function configure(value: RequestsState, { enabled, items }: Config): RequestsState {
  const marks = new Map<string, Mark>()
  for (const { id, status } of items) {
    const mark = value.marks.get(id)
    // A draft that was only placed by its line must not lock whatever is there
    if (mark && (!locks(status) || spanOf(value.spans, mark)?.text === mark.original)) {
      marks.set(id, mark)
    }
  }

  const claimed = [...marks.values()].flatMap((mark) => spanOf(value.spans, mark) ?? [])
  const added = items.filter((item) => !marks.has(item.id))
  const sent = new Map(added.filter((i) => locks(i.status)).map((i) => [i.id, i.original]))
  for (const [id, anchor] of placeRequests(value.spans, added, claimed)) {
    // A locked paragraph has to say what was sent: the one at the saved line is not enough
    if (sent.has(id) && spanOf(value.spans, anchor)?.text !== sent.get(id)) continue
    const host = document.createElement('div')
    host.className = 'absolute cursor-default py-0.5'
    marks.set(id, { ...anchor, host })
  }
  return { ...value, enabled, items, marks }
}

export const requestsField = StateField.define<RequestsState>({
  create: (state) => ({
    enabled: false,
    items: [],
    spans: spansOf(state.doc.toString()),
    marks: new Map(),
    heights: new Map(),
    open: null
  }),
  update(value, tr) {
    let next = value
    if (tr.docChanged) {
      const { open } = value
      const spans = spansOf(tr.state.doc.toString())
      next = {
        ...value,
        spans,
        marks: moveMarks(value, tr, spans),
        open: open && { ...open, pos: tr.changes.mapPos(open.pos) }
      }
    }
    for (const effect of tr.effects) {
      if (effect.is(restoreMarks)) {
        const marks = new Map(next.marks)
        for (const [id, anchor] of effect.value) {
          const mark = marks.get(id)
          if (mark) marks.set(id, { ...anchor, host: mark.host })
        }
        next = { ...next, marks }
      }
      if (effect.is(configureRequests)) next = configure(next, effect.value)
      if (effect.is(setHeights)) {
        next = { ...next, heights: new Map([...next.heights, ...effect.value]) }
      }
      if (effect.is(openBox)) next = { ...next, open: effect.value }
      if (effect.is(closeBox)) next = { ...next, open: null }
    }
    if (next.open) {
      const span = spanOfOpen(tr.state, next)
      const { editing, idea } = next.open
      const placed = idea !== null || (span && (editing !== null || !isTaken(next, span)))
      // What was sent can no longer be edited
      const sent = next.items.some((item) => item.id === editing && item.status !== 'draft')
      if (!next.enabled || !placed || sent) {
        next = { ...next, open: null }
      }
    }
    return next
  },
  provide: (field) => [
    // Block widgets must be read straight from the state, not through a function of the view
    EditorView.decorations.compute([field], draw),
    EditorView.contentAttributes.compute([field], roomAtEnd),
    EditorView.editorAttributes.compute([field], roomForMarks)
  ]
})

const rememberMarks = invertedEffects.of((tr) =>
  tr.docChanged ? [restoreMarks.of([...tr.startState.field(requestsField).marks])] : []
)

/** The paragraph the box is open for. */
export function openBlock(state: EditorState): Span | undefined {
  return spanOfOpen(state, state.field(requestsField))
}

/** The drafts that have a paragraph, numbered in the order they show in the note. */
export function draftRows(state: EditorState): (DraftRow & { span: Span })[] {
  const { enabled, items, spans, marks } = state.field(requestsField)
  if (!enabled) return []

  return items
    .filter((item) => item.status === 'draft')
    .flatMap(({ id, prompt, error }) => {
      const mark = marks.get(id)
      const span = mark && spanOf(spans, mark)
      return mark && span ? [{ id, prompt, error, span, from: mark.from, host: mark.host }] : []
    })
    .sort((a, b) => a.span.from - b.span.from || a.from - b.from)
    .map(({ id, prompt, error, span, host }, i) => ({
      id,
      prompt,
      error,
      span,
      host,
      number: i + 1
    }))
}

/** The sent requests that have a paragraph, in the order they show in the note. */
export function lockedRows(state: EditorState): (LockedRow & { span: Span })[] {
  const { items, spans, marks } = state.field(requestsField)
  return items
    .flatMap(({ id, prompt, result, status, agentName, startedAt }) => {
      const mark = marks.get(id)
      const span = mark && spanOf(spans, mark)
      if (!locks(status) || !mark || !span) return []
      return [{ id, prompt, result, status, agentName, startedAt, span, host: mark.host }]
    })
    .sort((a, b) => a.span.from - b.span.from)
}

/** The paragraphs that can't be changed, in order. */
export function lockedSpans(state: EditorState): Span[] {
  return [...new Set(lockedRows(state).map((row) => row.span))]
}

/**
 * True for an undo or redo that would change the text while the note has sent requests: a step of
 * the history could otherwise reach into a locked paragraph.
 */
export function blocksHistory(tr: Transaction): boolean {
  return (
    tr.docChanged &&
    (tr.isUserEvent('undo') || tr.isUserEvent('redo')) &&
    tr.startState.field(requestsField).items.some((item) => locks(item.status))
  )
}

const keepLocked = EditorState.transactionFilter.of((tr) =>
  guardLocked(tr, lockedSpans(tr.startState))
)

/**
 * Where each request of the note is now, to save it along with the text. Of a sent one only the
 * line: its text is the one that was sent.
 */
export function markReports(state: EditorState): MarkReport[] {
  const { items, spans, marks } = state.field(requestsField)
  return items.flatMap<MarkReport>(({ id, status }) => {
    const mark = marks.get(id)
    if (!mark) return []
    const span = spanOf(spans, mark)
    if (status === 'draft') {
      const place = span && { line: span.line, original: span.text }
      return [{ id, removed: !isAttached(mark) && mark.removed, place }]
    }
    return locks(status) && span ? [{ id, removed: false, place: { line: span.line } }] : []
  })
}

class HostWidget extends WidgetType {
  constructor(readonly host: HTMLElement) {
    super()
  }

  eq(other: HostWidget): boolean {
    return other.host === this.host
  }

  toDOM(): HTMLElement {
    return this.host
  }
}

/** What shows under the paragraphs: every request but the draft being edited. */
function shownRows(state: EditorState): PlacedRow[] {
  const { open } = state.field(requestsField)
  const drafts = draftRows(state).filter((row) => row.id !== open?.editing)
  return [...drafts, ...lockedRows(state)].sort((a, b) => a.span.from - b.span.from)
}

function heightOf(state: EditorState, rows: { id: string }[]): number {
  const { heights } = state.field(requestsField)
  return rows.reduce((total, row) => total + (heights.get(row.id) ?? ROW_HEIGHT), 0)
}

// The rows are not part of the editor's content: it only leaves them room, above the line that
// follows their paragraph or, at the end of the note, under the last one. A block widget there
// makes CodeMirror lose line breaks and accents when it reads from the DOM what was typed
function roomAtEnd(state: EditorState): Record<string, string> {
  const last = shownRows(state).filter((row) => row.span.to === state.doc.length)
  return { style: `padding-bottom: ${heightOf(state, last)}px` }
}

/** The margin is only as wide as the numbers and padlocks need while there are any. */
function roomForMarks(state: EditorState): Record<string, string> {
  const marked = draftRows(state).length > 0 || lockedRows(state).length > 0
  return marked ? { class: 'cm-with-marks' } : {}
}

/** The paragraphs with a background: locked, with a draft or being asked about. */
function highlightedSpans(state: EditorState): Set<Span> {
  const openSpan = spanOfOpen(state, state.field(requestsField))
  const spans = new Set([...draftRows(state).map((row) => row.span), ...lockedSpans(state)])
  if (openSpan) spans.add(openSpan)
  return spans
}

/** Room for the rows of a paragraph, above the line that follows it. */
function roomAfter(state: EditorState, span: Span): number {
  if (span.to >= state.doc.length) return 0
  return heightOf(
    state,
    shownRows(state).filter((row) => row.span === span)
  )
}

function offsets(state: EditorState): Map<number, number> {
  const spans = [...highlightedSpans(state)]
  const found = new Map(spans.map((span) => [span.from, HIGHLIGHT_PADDING]))
  // The room replaces the padding of the line, as its inline style does
  for (const span of spans) {
    const height = roomAfter(state, span)
    if (height > 0) found.set(span.to + 1, height)
  }
  return found
}

function draw(state: EditorState): DecorationSet {
  const value = state.field(requestsField)
  const { open } = value
  const openSpan = spanOfOpen(state, value)
  const rows = draftRows(state)
  const { doc } = state
  const ranges: Range<Decoration>[] = []
  const locked = new Set(lockedSpans(state))

  for (const span of highlightedSpans(state)) {
    const kind = locked.has(span) ? 'locked' : span === openSpan ? 'request' : 'draft'
    const numbers = rows.filter((row) => row.span === span).map((row) => row.number)
    const last = span.line + span.lines.length - 1
    for (let number = span.line; number <= last; number++) {
      const first = number === span.line
      const classes = [
        `cm-${kind}-line`,
        first && `cm-${kind}-first`,
        number === last && `cm-${kind}-last`
      ]
      ranges.push(
        Decoration.line({
          class: classes.filter(Boolean).join(' '),
          // Drawn by CSS, so the number is never part of the text
          attributes:
            first && numbers.length > 0 ? { 'data-request-number': numbers.join('\n') } : undefined
        }).range(doc.line(number).from)
      )
    }

    const height = roomAfter(state, span)
    if (height > 0) {
      const room = { style: `padding-top: ${height}px` }
      ranges.push(Decoration.line({ attributes: room }).range(span.to + 1))
    }
  }

  const below = open && open.idea !== null ? writeSpot(state, open.pos).to : openSpan?.to
  if (open && below !== undefined) {
    ranges.push(
      Decoration.widget({ widget: new HostWidget(open.host), block: true, side: 1 }).range(below)
    )
  }

  return Decoration.set(ranges, true)
}

type WriteSpot = {
  /** What the idea replaces. */
  from: number
  to: number
  /** Line breaks that keep it apart from the text around it. */
  before: string
  after: string
  /** What is already written there, to start from it. */
  idea: string
}

/** The same sentence, or one that goes on from it. */
function continues(typed: string, idea: string): boolean {
  return typed.startsWith(idea) && !/^[\p{L}\p{N}]/u.test(typed.slice(idea.length))
}

const HEADING = /^#{1,6}[ \t]+/

/**
 * Where the idea for a new text goes: in a blank line, in the place of a paragraph of one line,
 * which is the idea itself, or under a heading or any other paragraph. With another idea typed, what
 * was written is not lost: the new one goes under it.
 */
export function writeSpot(
  state: EditorState,
  pos: number,
  typed?: string,
  placed?: string
): WriteSpot {
  const value = state.field(requestsField)
  const { doc } = state
  const block = blockOf(state, value.spans, pos)
  const isText = (number: number): boolean =>
    number >= 1 && number <= doc.lines && doc.line(number).text.trim() !== ''

  if (!block) {
    const { from, to, number } = doc.lineAt(pos)
    return {
      from,
      to,
      before: isText(number - 1) ? '\n' : '',
      after: isText(number + 1) ? '\n' : '',
      idea: ''
    }
  }

  const alone = block.lines.length === 1 && !isTaken(value, block)
  const heading = HEADING.test(block.text)
  const idea = alone ? block.text.replace(HEADING, '').trim() : ''
  const kept = typed !== undefined && block.text !== placed && !continues(typed, idea)
  if (alone && !heading && !kept)
    return { from: block.from, to: block.to, before: '', after: '', idea }

  const after = isText(block.line + block.lines.length) ? '\n' : ''
  return { from: block.to, to: block.to, before: '\n\n', after, idea }
}

/** Opens the box that asks what text to write; in an empty note it starts with the title. */
export function askToWrite(view: EditorView, title: string): void {
  const { doc, selection } = view.state
  const empty = doc.toString().trim() === ''
  const pos = selection.main.head
  showBox(view, pos, null, empty ? title.trim() : writeSpot(view.state, pos).idea)
}

/**
 * Puts the idea in the note as a paragraph of its own, for the text to take its place. Fails if it
 * can't be one, as after an open code fence: the request would take what is around it too.
 */
export function placeIdea(view: EditorView, open: OpenBox, idea: string): Span {
  const { from, to, before, after } = writeSpot(view.state, open.pos, idea, open.placed)
  const start = from + before.length
  const tr = view.state.update({
    changes: { from, to, insert: before + idea + after },
    selection: { anchor: start + idea.length },
    effects: openBox.of({ ...open, pos: start, placed: idea }),
    userEvent: 'input.outside',
    annotations: isolateHistory.of('full')
  })
  const block = spansOf(tr.newDoc.toString()).find((span) => span.from === start)
  if (block?.text !== idea) throw new Error('La idea no queda en un párrafo aparte')
  view.dispatch(tr)
  return block
}

function showBox(
  view: EditorView,
  pos: number,
  editing: string | null,
  idea: string | null = null
): void {
  const host = document.createElement('div')
  host.dataset.requestBox = ''
  host.className = '-mx-3.5 cursor-default py-1'
  view.dispatch({ effects: openBox.of({ pos, editing, idea, host }) })
}

/** Reopens the box on the paragraph of a request, to change what was asked. */
export function editRequest(view: EditorView, id: string): void {
  const mark = view.state.field(requestsField).marks.get(id)
  if (mark) showBox(view, mark.from, id)
}

function createButton(): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-label', 'Pedir algo sobre este párrafo')
  // The "before" makes it easier to hit: 24px each way, over the line numbers too (z-index 200)
  button.className =
    'absolute z-201 flex size-4 cursor-pointer items-center justify-center rounded text-muted before:absolute before:-inset-y-1 before:-left-1.5 before:-right-0.5 hover:bg-agent-500 hover:text-agent-500-fg focus-visible:outline-2 focus-visible:outline-focus'
  button.innerHTML =
    '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  return button
}

type RowSpot = { row: PlacedRow; top: number }

/** Lays each row under its paragraph, in the room left for it. */
const rowLayer = ViewPlugin.fromClass(
  class {
    hosts = new Map<HTMLElement, string>()
    observer = new ResizeObserver((entries) => this.resized(entries))

    constructor(readonly view: EditorView) {
      this.place()
    }

    update(): void {
      this.place()
    }

    destroy(): void {
      this.observer.disconnect()
      this.hosts.forEach((_, host) => host.remove())
    }

    place(): void {
      this.view.requestMeasure({
        key: this,
        read: () => this.spots(),
        write: (spots) => this.write(spots)
      })
    }

    spots(): RowSpot[] {
      const { view } = this
      const { state, contentDOM } = view
      // Where the next row of each paragraph goes
      const tops = new Map<Span, number>()
      return shownRows(state).map((row) => {
        const { span } = row
        const top =
          tops.get(span) ??
          contentDOM.offsetTop +
            (span.to < state.doc.length
              ? view.lineBlockAt(span.to + 1).top
              : view.lineBlockAt(span.to).bottom)
        tops.set(span, top + heightOf(state, [row]))
        return { row, top }
      })
    }

    write(spots: RowSpot[]): void {
      const { contentDOM, scrollDOM } = this.view
      const shown = new Set(spots.map(({ row }) => row.host))
      for (const [host] of this.hosts) {
        if (shown.has(host)) continue
        this.observer.unobserve(host)
        this.hosts.delete(host)
        host.remove()
      }
      // Kept in the order of the note, which is the one of the keyboard and screen readers
      let previous: ChildNode = contentDOM
      for (const { row, top } of spots) {
        const { host } = row
        host.style.top = `${top}px`
        host.style.left = `${contentDOM.offsetLeft}px`
        // Up to the padding of the scroller, so it shrinks along with the editor
        host.style.right = '14px'
        host.toggleAttribute('data-request-row', !('status' in row))
        host.toggleAttribute('data-lock-row', 'status' in row)
        if (previous.nextSibling !== host) {
          scrollDOM.insertBefore(host, previous.nextSibling)
        }
        previous = host
        if (!this.hosts.has(host)) {
          this.hosts.set(host, row.id)
          this.observer.observe(host)
        }
      }
    }

    resized(entries: ResizeObserverEntry[]): void {
      const { heights } = this.view.state.field(requestsField)
      const changed = new Map<string, number>()
      for (const { target } of entries) {
        const host = target as HTMLElement
        const id = this.hosts.get(host)
        const height = host.offsetHeight
        if (id && height > 0 && height !== (heights.get(id) ?? ROW_HEIGHT)) {
          changed.set(id, height)
        }
      }
      if (changed.size > 0) {
        this.view.dispatch({ effects: setHeights.of(changed) })
      }
    }
  }
)

function createLock(): HTMLElement {
  const lock = document.createElement('span')
  lock.setAttribute('role', 'img')
  lock.setAttribute('aria-label', 'Párrafo bloqueado')
  lock.className =
    'absolute flex size-7 cursor-default items-center justify-center rounded-full bg-selected text-fg'
  lock.innerHTML =
    '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  return lock
}

/** A padlock in the margin of each locked paragraph. */
const lockLayer = ViewPlugin.fromClass(
  class {
    locks: HTMLElement[] = []

    constructor(readonly view: EditorView) {
      this.place()
    }

    update(): void {
      this.place()
    }

    destroy(): void {
      this.locks.forEach((lock) => lock.remove())
    }

    place(): void {
      this.view.requestMeasure({
        key: this,
        read: () => {
          const { state, contentDOM } = this.view
          return lockedSpans(state).map((span) => ({
            // Level with the number of a draft
            top: contentDOM.offsetTop + this.view.lineBlockAt(span.from).top + 4,
            left: contentDOM.offsetLeft + LOCK_LEFT
          }))
        },
        write: (spots) => {
          while (this.locks.length > spots.length) this.locks.pop()!.remove()
          spots.forEach(({ top, left }, i) => {
            const lock = (this.locks[i] ??= createLock())
            lock.style.top = `${top}px`
            lock.style.left = `${left}px`
            if (!lock.isConnected) this.view.scrollDOM.append(lock)
          })
        }
      })
    }
  }
)

/** The "+" beside the selected text. Without a selection there is none. */
const selectionButton = ViewPlugin.fromClass(
  class {
    button = createButton()
    pressed: Node | null = null
    /** While the mouse is selecting, the "+" would get in its way. */
    selecting = false

    constructor(readonly view: EditorView) {
      this.button.addEventListener('mousedown', (e) => e.preventDefault())
      this.button.addEventListener('click', () => this.open())
      this.button.addEventListener('blur', () => this.place())
      view.scrollDOM.addEventListener('scroll', this.onScroll)
      document.addEventListener('pointerdown', this.onPointerDown, true)
      document.addEventListener('pointerup', this.onPointerEnd, true)
      document.addEventListener('pointercancel', this.onPointerEnd, true)
      document.addEventListener('click', this.onClick, true)
      this.place()
    }

    update(): void {
      this.place()
    }

    destroy(): void {
      this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
      document.removeEventListener('pointerdown', this.onPointerDown, true)
      document.removeEventListener('pointerup', this.onPointerEnd, true)
      document.removeEventListener('pointercancel', this.onPointerEnd, true)
      document.removeEventListener('click', this.onClick, true)
      this.button.remove()
    }

    place(): void {
      this.view.requestMeasure({
        key: this,
        read: () => this.spot(),
        write: (spot) => {
          if (!spot) {
            // Scrolled out of sight while it had the focus: the keyboard goes on in the text
            const { open } = this.view.state.field(requestsField)
            if (!open && document.activeElement === this.button) this.view.focus()
            this.button.remove()
            return
          }
          this.button.dataset.from = String(spot.from)
          this.button.style.top = `${spot.top}px`
          this.button.style.left = `${spot.left}px`
          if (!this.button.isConnected) this.view.scrollDOM.append(this.button)
        }
      })
    }

    spot(): Spot | null {
      const { view } = this
      const { state, contentDOM, scrollDOM } = view
      const focused = view.dom.contains(view.root.activeElement)
      if (!focused || this.selecting || state.field(requestsField).open) return null

      // Of a selection taller than the editor, the first paragraph in sight
      const { scrollTop, clientHeight } = scrollDOM
      const seen = scrollTop - contentDOM.offsetTop
      const box = scrollDOM.getBoundingClientRect()
      const selected = selectedTexts(state).find(({ from, to }) => {
        if (view.lineBlockAt(to).bottom <= seen) return false
        if (view.lineBlockAt(from).top >= seen + clientHeight) return false
        // What is far from the view is not drawn and has no coordinates
        const end = view.coordsAtPos(to, -1)
        const start = view.coordsAtPos(from, 1)
        return (!end || end.bottom > box.top) && (!start || start.top < box.bottom)
      })
      if (!selected) return null

      // Beside the first selected row, in the space before the text so that it covers none
      const start = view.coordsAtPos(selected.from, 1)
      const middle = start ? (start.top + start.bottom) / 2 - box.top : 0
      const top = Math.max(0, Math.min(middle - BUTTON_SIZE / 2, clientHeight - BUTTON_SIZE))
      return {
        from: selected.from,
        top: scrollTop + top,
        left: contentDOM.offsetLeft - BUTTON_GAP - BUTTON_SIZE
      }
    }

    open(): void {
      showBox(this.view, Number(this.button.dataset.from), null)
    }

    onScroll = (): void => this.place()

    onPointerDown = (e: PointerEvent): void => {
      this.pressed = e.target as Node
      if (e.button === 0 && this.view.contentDOM.contains(this.pressed)) {
        this.selecting = true
        this.place()
      }
    }

    onPointerEnd = (): void => {
      if (!this.selecting) return
      this.selecting = false
      this.place()
    }

    // Closes on click, not on press: removing the box earlier would move the text under the mouse
    onClick = (e: MouseEvent): void => {
      const origin = (e.detail > 0 && this.pressed) || (e.target as Node)
      this.pressed = null
      const { open } = this.view.state.field(requestsField)
      if (!open || open.host.contains(origin)) return
      this.view.dispatch({ effects: closeBox.of(null) })
    }
  }
)

export const paragraphRequests: Extension = [
  requestsField,
  lineOffsets.compute([requestsField], offsets),
  rememberMarks,
  keepLocked,
  rowLayer,
  lockLayer,
  selectionButton
]
