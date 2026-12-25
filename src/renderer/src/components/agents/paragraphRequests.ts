import { invertedEffects } from '@codemirror/commands'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension, Range, Transaction } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { AgentRequest } from '../../../../shared/types'
import { blockAt } from '../../lib/blocks'
import { externalChange } from '../../lib/editorText'
import { isAttached, moveAnchor, placeRequests, spanOf, spansOf } from '../../lib/requestMarks'
import type { Anchor, MarkReport, Span } from '../../lib/requestMarks'

export type NoteRequest = Pick<AgentRequest, 'id' | 'line' | 'original' | 'prompt' | 'status'>

export type OpenBox = {
  /** Start of the line it was opened on. */
  pos: number
  /** Id of the request being edited; null to ask for a new one. */
  editing: string | null
  /** Where React draws the box. It outlives the editor's redraws, so the typed text does too. */
  host: HTMLElement
}

/** A draft as it shows under its paragraph. */
export type DraftRow = {
  id: string
  prompt: string
  number: number
  /** Where React draws the row. */
  host: HTMLElement
}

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
  hover: number | null
  open: OpenBox | null
}

type Spot = { from: number; top: number; left: number }

// Offsets of the "+" from the text, taken from the design
const BUTTON_LEFT = -52
const BUTTON_SIZE = 28

// Height of a row before it is measured
const ROW_HEIGHT = 34

export const configureRequests = StateEffect.define<Config>()
export const closeBox = StateEffect.define<null>()
const openBox = StateEffect.define<OpenBox>()
const setHover = StateEffect.define<number | null>()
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
  if (!open) return undefined
  if (open.editing === null) return blockOf(state, spans, open.pos)

  const mark = marks.get(open.editing)
  return mark && spanOf(spans, mark)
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
  return new Map(
    [...value.marks].map(([id, mark]) => [id, { ...moveAnchor(mark, edit), host: mark.host }])
  )
}

function configure(value: RequestsState, { enabled, items }: Config): RequestsState {
  const marks = new Map<string, Mark>()
  for (const { id } of items) {
    const mark = value.marks.get(id)
    if (mark) marks.set(id, mark)
  }

  const claimed = [...marks.values()].flatMap((mark) => spanOf(value.spans, mark) ?? [])
  const added = items.filter((item) => !marks.has(item.id))
  for (const [id, anchor] of placeRequests(value.spans, added, claimed)) {
    const host = document.createElement('div')
    host.dataset.requestRow = ''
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
    hover: null,
    open: null
  }),
  update(value, tr) {
    let next = value
    if (tr.docChanged) {
      const { hover, open } = value
      const spans = spansOf(tr.state.doc.toString())
      next = {
        ...value,
        spans,
        marks: moveMarks(value, tr, spans),
        hover: hover === null ? null : tr.changes.mapPos(hover),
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
      if (effect.is(setHover)) next = { ...next, hover: effect.value }
      if (effect.is(setHeights)) {
        next = { ...next, heights: new Map([...next.heights, ...effect.value]) }
      }
      if (effect.is(openBox)) next = { ...next, open: effect.value }
      if (effect.is(closeBox)) next = { ...next, open: null }
    }
    if (next.open) {
      const span = spanOfOpen(tr.state, next)
      if (!next.enabled || !span || (next.open.editing === null && isTaken(next, span))) {
        next = { ...next, open: null }
      }
    }
    return next
  },
  provide: (field) => [
    // Block widgets must be read straight from the state, not through a function of the view
    EditorView.decorations.compute([field], draw),
    EditorView.contentAttributes.compute([field], roomAtEnd)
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
    .flatMap(({ id, prompt }) => {
      const mark = marks.get(id)
      const span = mark && spanOf(spans, mark)
      return mark && span ? [{ id, prompt, span, from: mark.from, host: mark.host }] : []
    })
    .sort((a, b) => a.span.from - b.span.from || a.from - b.from)
    .map(({ id, prompt, span, host }, i) => ({ id, prompt, span, host, number: i + 1 }))
}

/** Where each draft of the note is now, to save it along with the text. */
export function markReports(state: EditorState): MarkReport[] {
  const { items, spans, marks } = state.field(requestsField)
  return items
    .filter((item) => item.status === 'draft')
    .flatMap(({ id }) => {
      const mark = marks.get(id)
      if (!mark) return []
      const span = spanOf(spans, mark)
      const place = span && { line: span.line, original: span.text }
      return [{ id, removed: !isAttached(mark) && mark.removed, place }]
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

/** The drafts shown under their paragraph: all but the one being edited. */
function shownRows(state: EditorState): (DraftRow & { span: Span })[] {
  const { open } = state.field(requestsField)
  return draftRows(state).filter((row) => row.id !== open?.editing)
}

function heightOf(state: EditorState, rows: DraftRow[]): number {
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

function draw(state: EditorState): DecorationSet {
  const value = state.field(requestsField)
  const { open } = value
  const openSpan = spanOfOpen(state, value)
  const rows = draftRows(state)
  const shown = shownRows(state)
  const { doc } = state
  const ranges: Range<Decoration>[] = []

  const spans = new Set(rows.map((row) => row.span))
  if (openSpan) spans.add(openSpan)

  for (const span of spans) {
    const kind = span === openSpan ? 'request' : 'draft'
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

    const height = heightOf(
      state,
      shown.filter((row) => row.span === span)
    )
    if (height > 0 && span.to < doc.length) {
      const room = { style: `padding-top: ${height}px` }
      ranges.push(Decoration.line({ attributes: room }).range(span.to + 1))
    }
  }

  if (open && openSpan) {
    ranges.push(
      Decoration.widget({ widget: new HostWidget(open.host), block: true, side: 1 }).range(
        openSpan.to
      )
    )
  }

  return Decoration.set(ranges, true)
}

function showBox(view: EditorView, pos: number, editing: string | null): void {
  const host = document.createElement('div')
  host.dataset.requestBox = ''
  host.className = '-mx-3.5 cursor-default py-1'
  view.dispatch({ effects: openBox.of({ pos, editing, host }) })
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
  button.className =
    'absolute z-10 flex size-7 cursor-pointer items-center justify-center rounded-full bg-agent-500 text-agent-500-fg focus-visible:outline-2 focus-visible:outline-focus'
  button.innerHTML =
    '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  return button
}

type RowSpot = { row: DraftRow; top: number }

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
        host.style.width = `${contentDOM.clientWidth}px`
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

/** The single "+" of the margin: it follows the mouse and, without it, the caret. */
const marginButton = ViewPlugin.fromClass(
  class {
    button = createButton()
    pressed: Node | null = null

    constructor(readonly view: EditorView) {
      this.button.addEventListener('mousedown', (e) => e.preventDefault())
      this.button.addEventListener('click', () => this.open())
      this.button.addEventListener('blur', () => this.place())
      view.dom.addEventListener('mousemove', this.onMouseMove)
      view.dom.addEventListener('mouseleave', this.onMouseLeave)
      document.addEventListener('pointerdown', this.onPointerDown, true)
      document.addEventListener('click', this.onClick, true)
      this.place()
    }

    update(): void {
      this.place()
    }

    destroy(): void {
      this.view.dom.removeEventListener('mousemove', this.onMouseMove)
      this.view.dom.removeEventListener('mouseleave', this.onMouseLeave)
      document.removeEventListener('pointerdown', this.onPointerDown, true)
      document.removeEventListener('click', this.onClick, true)
      this.button.remove()
    }

    place(): void {
      this.view.requestMeasure({
        key: this,
        read: () => this.spot(),
        write: (spot) => {
          if (!spot) {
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
      const { state, contentDOM } = view
      const value = state.field(requestsField)
      const { enabled, spans, hover, open } = value
      const focused = view.dom.contains(view.root.activeElement)
      const pos = hover ?? open?.pos ?? (focused ? state.selection.main.head : null)
      if (!enabled || pos === null) return null

      const block = blockOf(state, spans, pos)
      if (!block || isTaken(value, block)) return null

      const { from } = state.doc.line(block.line)
      const highlighted = spanOfOpen(state, value) === block
      // Centered on the first line; a highlighted paragraph has padding above its text
      const offset = highlighted ? 4 : (view.defaultLineHeight - BUTTON_SIZE) / 2
      const top = contentDOM.offsetTop + view.lineBlockAt(from).top + offset
      return { from, top: Math.max(0, top), left: contentDOM.offsetLeft + BUTTON_LEFT }
    }

    open(): void {
      const { state } = this.view
      const pos = Number(this.button.dataset.from)
      const value = state.field(requestsField)
      if (value.open && spanOfOpen(state, value) === blockOf(state, value.spans, pos)) {
        value.open.host.querySelector('input')?.focus()
        return
      }
      showBox(this.view, pos, null)
    }

    hover(pos: number | null): void {
      if (pos !== this.view.state.field(requestsField).hover) {
        this.view.dispatch({ effects: setHover.of(pos) })
      }
    }

    onMouseMove = (e: MouseEvent): void => {
      const target = e.target as Element
      if (this.button.contains(target)) return

      const { view } = this
      let pos: number | null = null
      if (!target.closest('[data-request-box]')) {
        const height = e.clientY - view.documentTop
        const line = view.lineBlockAtHeight(height)
        const { spans } = view.state.field(requestsField)
        if (height >= line.top && height < line.bottom && blockOf(view.state, spans, line.from)) {
          pos = line.from
        }
      }

      // The "+" is taller than a line: don't lose it while the pointer travels to it
      if (pos === null && this.button.isConnected) {
        const { top, bottom } = this.button.getBoundingClientRect()
        const inMargin = e.clientX < view.contentDOM.getBoundingClientRect().left
        if (inMargin && e.clientY >= top && e.clientY <= bottom) return
      }
      this.hover(pos)
    }

    onMouseLeave = (): void => this.hover(null)

    onPointerDown = (e: PointerEvent): void => {
      this.pressed = e.target as Node
    }

    // Closes on click, not on press: removing the box earlier would move the text under the mouse
    onClick = (e: MouseEvent): void => {
      const origin = (e.detail > 0 && this.pressed) || (e.target as Node)
      this.pressed = null
      const { open } = this.view.state.field(requestsField)
      if (!open || open.host.contains(origin) || this.button.contains(origin)) return
      this.view.dispatch({ effects: closeBox.of(null) })
    }
  }
)

export const paragraphRequests: Extension = [requestsField, rememberMarks, rowLayer, marginButton]
