import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { blockAt, splitBlocks } from '../../lib/blocks'
import type { Block } from '../../lib/blocks'

export type OpenBox = {
  /** Start of the line it was opened on. */
  pos: number
  /** Where React draws the box. It outlives the editor's redraws, so the typed text does too. */
  host: HTMLElement
}

type Config = {
  /** False for a note in the trash. */
  enabled: boolean
  /** Text of the paragraphs that already have a request. */
  taken: ReadonlySet<string>
}

type RequestsState = Config & {
  blocks: Block[]
  hover: number | null
  open: OpenBox | null
}

type Spot = { from: number; top: number; left: number }

// Offsets of the "+" from the text, taken from the design
const BUTTON_LEFT = -52
const BUTTON_SIZE = 28

export const configureRequests = StateEffect.define<Config>()
export const closeBox = StateEffect.define<null>()
const openBox = StateEffect.define<OpenBox>()
const setHover = StateEffect.define<number | null>()

function blockOf(state: EditorState, blocks: Block[], pos: number): Block | undefined {
  return blockAt(blocks, state.doc.lineAt(pos).number)
}

export const requestsField = StateField.define<RequestsState>({
  create: (state) => ({
    enabled: false,
    taken: new Set(),
    blocks: splitBlocks(state.doc.toString()),
    hover: null,
    open: null
  }),
  update(value, tr) {
    let next = value
    if (tr.docChanged) {
      const { hover, open } = value
      next = {
        ...value,
        blocks: splitBlocks(tr.state.doc.toString()),
        hover: hover === null ? null : tr.changes.mapPos(hover),
        open: open && { ...open, pos: tr.changes.mapPos(open.pos) }
      }
    }
    for (const effect of tr.effects) {
      if (effect.is(configureRequests)) next = { ...next, ...effect.value }
      if (effect.is(setHover)) next = { ...next, hover: effect.value }
      if (effect.is(openBox)) next = { ...next, open: effect.value }
      if (effect.is(closeBox)) next = { ...next, open: null }
    }
    if (next.open) {
      const block = blockOf(tr.state, next.blocks, next.open.pos)
      if (!next.enabled || !block || next.taken.has(block.text)) {
        next = { ...next, open: null }
      }
    }
    return next
  },
  // Block widgets must be read straight from the state, not through a function of the view
  provide: (field) => EditorView.decorations.compute([field], draw)
})

/** The paragraph the box is open for. */
export function openBlock(state: EditorState): Block | undefined {
  const { open, blocks } = state.field(requestsField)
  return open ? blockOf(state, blocks, open.pos) : undefined
}

class BoxWidget extends WidgetType {
  constructor(readonly host: HTMLElement) {
    super()
  }

  eq(other: BoxWidget): boolean {
    return other.host === this.host
  }

  toDOM(): HTMLElement {
    return this.host
  }
}

function draw(state: EditorState): DecorationSet {
  const { open, blocks } = state.field(requestsField)
  const block = open && blockOf(state, blocks, open.pos)
  if (!open || !block) return Decoration.none

  const { doc } = state
  const last = block.line + block.lines.length - 1
  const ranges: Range<Decoration>[] = []
  for (let number = block.line; number <= last; number++) {
    const classes = [
      'cm-request-line',
      number === block.line && 'cm-request-first',
      number === last && 'cm-request-last'
    ]
    ranges.push(
      Decoration.line({ class: classes.filter(Boolean).join(' ') }).range(doc.line(number).from)
    )
  }
  ranges.push(
    Decoration.widget({ widget: new BoxWidget(open.host), block: true, side: 1 }).range(
      doc.line(last).to
    )
  )
  return Decoration.set(ranges, true)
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
      const { enabled, taken, blocks, hover, open } = state.field(requestsField)
      const focused = view.dom.contains(view.root.activeElement)
      const pos = hover ?? open?.pos ?? (focused ? state.selection.main.head : null)
      if (!enabled || pos === null) return null

      const block = blockOf(state, blocks, pos)
      if (!block || taken.has(block.text)) return null

      const { from } = state.doc.line(block.line)
      const highlighted = open !== null && blockOf(state, blocks, open.pos) === block
      // Centered on the first line; a highlighted paragraph has padding above its text
      const offset = highlighted ? 4 : (view.defaultLineHeight - BUTTON_SIZE) / 2
      const top = contentDOM.offsetTop + view.lineBlockAt(from).top + offset
      return { from, top: Math.max(0, top), left: contentDOM.offsetLeft + BUTTON_LEFT }
    }

    open(): void {
      const { state } = this.view
      const pos = Number(this.button.dataset.from)
      const { blocks, open } = state.field(requestsField)
      if (open && blockOf(state, blocks, open.pos) === blockOf(state, blocks, pos)) {
        open.host.querySelector('input')?.focus()
        return
      }
      const host = document.createElement('div')
      host.dataset.requestBox = ''
      host.className = '-mx-3.5 cursor-default py-1'
      this.view.dispatch({ effects: openBox.of({ pos, host }) })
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
        const { blocks } = view.state.field(requestsField)
        if (height >= line.top && height < line.bottom && blockOf(view.state, blocks, line.from)) {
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

export const paragraphRequests: Extension = [requestsField, marginButton]
