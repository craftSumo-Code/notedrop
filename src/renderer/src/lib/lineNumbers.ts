import { Facet } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import { gutter, GutterMarker, highlightActiveLineGutter } from '@codemirror/view'

/** Space above the text of some lines, by position of their start: their number goes below it. */
export const lineOffsets = Facet.define<ReadonlyMap<number, number>, ReadonlyMap<number, number>>({
  combine: (values) => values[0] ?? new Map()
})

class NumberMarker extends GutterMarker {
  constructor(
    readonly text: string,
    readonly offset = 0
  ) {
    super()
  }

  eq(other: NumberMarker): boolean {
    return other.text === this.text && other.offset === this.offset
  }

  toDOM(): HTMLElement {
    const number = document.createElement('div')
    number.textContent = this.text
    number.style.paddingTop = `${this.offset}px`
    return number
  }
}

/** The widest number of the note, and at least two digits so that short ones don't shift. */
function widest({ doc }: EditorState): NumberMarker {
  return new NumberMarker('9'.repeat(Math.max(2, String(doc.lines).length)))
}

/** Numbers each line, like a code editor. A wrapped line has only one, beside its first row. */
export const lineNumbers: Extension = [
  gutter({
    class: 'cm-lineNumbers',
    lineMarker: ({ state }, { from }) =>
      new NumberMarker(String(state.doc.lineAt(from).number), state.facet(lineOffsets).get(from)),
    lineMarkerChange: ({ startState, state }) =>
      startState.facet(lineOffsets) !== state.facet(lineOffsets),
    initialSpacer: ({ state }) => widest(state),
    updateSpacer: (spacer, { state }) => {
      const next = widest(state)
      return next.eq(spacer as NumberMarker) ? spacer : next
    }
  }),
  highlightActiveLineGutter()
]
