import { EditorState } from '@codemirror/state'
import type { ChangeSpec } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { moveAnchor, placeRequests, spanOf, spansOf } from './requestMarks'
import type { Anchor } from './requestMarks'

const TEXT = 'Uno\n\nDos líneas\ndel segundo\n\nTres'
const SECOND = 'Dos líneas\ndel segundo'

function anchorOn(text: string, paragraph: string): Anchor {
  const span = spansOf(text).find((s) => s.text === paragraph)
  if (!span) throw new Error(`Falta ${paragraph}`)
  return { from: span.from, to: span.to, original: paragraph, removed: false }
}

type Doc = { text: string; anchor: Anchor }

function edit({ text, anchor }: Doc, changes: ChangeSpec, deletes = true): Doc {
  const state = EditorState.create({ doc: text })
  const tr = state.update({ changes })
  const next = tr.newDoc.toString()
  return {
    text: next,
    anchor: moveAnchor(anchor, {
      changes: tr.changes,
      before: state.doc,
      after: tr.newDoc,
      spansBefore: spansOf(text),
      spans: spansOf(next),
      deletes
    })
  }
}

const paragraphOf = ({ text, anchor }: Doc): string | undefined =>
  spanOf(spansOf(text), anchor)?.text

const second = (): Doc => ({ text: TEXT, anchor: anchorOn(TEXT, SECOND) })
const at = (part: string, text = TEXT): number => text.indexOf(part)

describe('spansOf', () => {
  it('da las posiciones de cada párrafo', () => {
    const spans = spansOf('a\n\n\n```\nb\n\n```\n\nc')

    expect(spans.map(({ line, from, to }) => [line, from, to])).toEqual([
      [1, 0, 1],
      [4, 4, 14],
      [9, 16, 17]
    ])
  })
})

describe('ubicar los pedidos guardados', () => {
  const lines = (placed: Map<string, Anchor>, text: string): [string, number | undefined][] =>
    [...placed].map(([id, anchor]) => [id, spanOf(spansOf(text), anchor)?.line])
  const repeated = 'igual\n\notro\n\nigual\n\nigual'

  it('toma el párrafo con el mismo texto más cercano a la línea guardada', () => {
    const placed = placeRequests(spansOf(repeated), [{ id: 'a', line: 6, original: 'igual' }])

    expect(lines(placed, repeated)).toEqual([['a', 5]])
  })

  it('encuentra el texto aunque se haya movido lejos', () => {
    const placed = placeRequests(spansOf(TEXT), [{ id: 'a', line: 1, original: 'Tres' }])

    expect(lines(placed, TEXT)).toEqual([['a', 6]])
  })

  it('no pone dos pedidos en el mismo párrafo si hay otro igual', () => {
    const placed = placeRequests(spansOf(repeated), [
      { id: 'a', line: 5, original: 'igual' },
      { id: 'b', line: 5, original: 'igual' }
    ])

    expect(Object.fromEntries(lines(placed, repeated))).toEqual({ a: 5, b: 7 })
  })

  it('no toma un párrafo que ya tiene pedido', () => {
    const spans = spansOf(repeated)
    const placed = placeRequests(spans, [{ id: 'b', line: 1, original: 'igual' }], [spans[0]])

    expect(lines(placed, repeated)).toEqual([['b', 5]])
  })

  it('sin coincidencia usa el párrafo de la línea guardada y conserva su texto', () => {
    const placed = placeRequests(spansOf(TEXT), [{ id: 'a', line: 4, original: 'No está' }])

    expect(lines(placed, TEXT)).toEqual([['a', 3]])
    expect(placed.get('a')).toMatchObject({ original: 'No está', removed: false })
  })

  it('sin párrafos lo deja sin ubicar y sin quitar', () => {
    const placed = placeRequests(spansOf('\n'), [{ id: 'a', line: 3, original: 'Algo' }])

    expect(placed.get('a')).toEqual({ from: 0, to: 0, original: 'Algo', removed: false })
  })
})

describe('seguir el párrafo al editar', () => {
  it('lo acompaña cuando se escriben o borran líneas arriba', () => {
    const above = edit(second(), { from: 0, insert: 'Cero\n\nMedio\n\n' })

    expect(paragraphOf(above)).toBe(SECOND)
    expect(paragraphOf(edit(above, { from: 0, to: at('Dos', above.text) }))).toBe(SECOND)
  })

  it('toma lo que se escribe al principio, en el medio y al final', () => {
    const start = edit(second(), { from: at('Dos'), insert: '> ' })
    const end = edit(start, { from: at('\n\nTres', start.text), insert: ' y más' })

    expect(paragraphOf(end)).toBe(`> ${SECOND} y más`)
    expect(end.anchor.original).toBe(`> ${SECOND} y más`)
  })

  it('una línea agregada justo arriba y separada después no se lleva la marca', () => {
    const entered = edit(second(), { from: at('Dos'), insert: '\n' })
    const typed = edit(entered, { from: at('Dos'), insert: 'Título' })

    expect(paragraphOf(typed)).toBe(`Título\n${SECOND}`)

    const split = edit(typed, { from: at('Dos') + 'Título'.length, insert: '\n' })

    expect(paragraphOf(split)).toBe(SECOND)
  })

  it('un título escrito pegado al principio y separado después no se lleva la marca', () => {
    const typed = edit(second(), { from: at('Dos'), insert: 'Título' })

    expect(paragraphOf(typed)).toBe(`Título${SECOND}`)

    const split = edit(typed, { from: at('Dos') + 'Título'.length, insert: '\n\n' })

    expect(paragraphOf(split)).toBe(SECOND)
  })

  it('escribir adelante y borrar lo que había no lo quita', () => {
    const typed = edit(second(), { from: at('Dos'), insert: 'Nuevo' })
    const rest = at('Dos') + 'Nuevo'.length
    const erased = edit(typed, { from: rest, to: rest + SECOND.length })

    expect(paragraphOf(erased)).toBe('Nuevo')
    expect(erased.anchor.removed).toBe(false)
  })

  it('al partirlo se queda con la primera mitad', () => {
    const split = edit(second(), { from: at('del'), insert: '\n' })

    expect(paragraphOf(split)).toBe('Dos líneas')
  })

  it('al unir dos párrafos con pedido, los dos quedan en el unido', () => {
    const join = { from: at('\n\nTres'), to: at('Tres'), insert: '\n' }
    const first = edit(second(), join)
    const last = edit({ text: TEXT, anchor: anchorOn(TEXT, 'Tres') }, join)

    expect(paragraphOf(first)).toBe(`${SECOND}\nTres`)
    expect(paragraphOf(last)).toBe(`${SECOND}\nTres`)
    expect(first.anchor.removed || last.anchor.removed).toBe(false)
  })

  it.each([
    ['solo el texto', at('Dos'), at('\n\nTres')],
    ['con la línea en blanco de abajo', at('Dos'), at('Tres')],
    ['con las líneas de arriba', at('\n\nDos'), at('\n\nTres')],
    ['desde el párrafo anterior', 1, at('\n\nTres')]
  ])('borrar el párrafo entero (%s) quita el pedido', (_, from, to) => {
    const deleted = edit(second(), { from, to })

    expect(deleted.anchor).toMatchObject({ removed: true })
    expect(paragraphOf(deleted)).toBeUndefined()
  })

  it('borrarlo letra por letra también lo quita, y no antes de la última', () => {
    let doc: Doc = { text: TEXT, anchor: anchorOn(TEXT, 'Tres') }
    for (let end = TEXT.length; end > at('Tres'); end--) {
      expect(doc.anchor.removed).toBe(false)
      doc = edit(doc, { from: end - 1, to: end })
    }

    expect(doc.anchor.removed).toBe(true)
  })

  it('borrar solo una parte no lo quita', () => {
    const deleted = edit(second(), { from: at('Dos'), to: at('del') })

    expect(paragraphOf(deleted)).toBe('del segundo')
    expect(deleted.anchor.removed).toBe(false)
  })

  it('escribir encima del párrafo no cuenta como borrarlo', () => {
    const replaced = edit(second(), { from: at('Dos'), to: at('\n\nTres'), insert: 'Nuevo' })

    expect(paragraphOf(replaced)).toBe('Nuevo')
    expect(replaced.anchor.removed).toBe(false)
  })

  it('escribir encima de varios párrafos sí lo quita', () => {
    const replaced = edit(second(), { from: 0, to: TEXT.length, insert: 'x' })

    expect(replaced.anchor.removed).toBe(true)
  })

  it('reemplazar todo con el mismo párrafo adentro lo mantiene', () => {
    const replaced = edit(second(), {
      from: 0,
      to: TEXT.length,
      insert: `Otra cosa\n\n${SECOND}`
    })

    expect(paragraphOf(replaced)).toBe(SECOND)
    expect(replaced.anchor.removed).toBe(false)
  })

  it('perderlo por deshacer o cortar no lo quita', () => {
    const lost = edit(second(), { from: at('Dos'), to: at('Tres') }, false)

    expect(lost.anchor.removed).toBe(false)
    expect(paragraphOf(lost)).toBeUndefined()
  })

  it('vuelve cuando se pega su texto en otro lado', () => {
    const cut = edit(second(), { from: at('Dos'), to: at('Tres') }, false)
    const pasted = edit(cut, { from: cut.text.length, insert: `\n\n${SECOND}` })

    expect(paragraphOf(pasted)).toBe(SECOND)
  })

  it('lo acompaña cuando se arrastra ese texto al final de la nota', () => {
    const text = 'Uno\n\nDos\n\nTres\n\n'

    // El soltar de CodeMirror: borra el origen e inserta en el destino en la misma transacción
    const dropped = edit(
      { text, anchor: anchorOn(text, 'Dos') },
      [
        { from: 5, to: 8 },
        { from: text.length, insert: 'Dos' }
      ],
      false
    )

    expect(dropped.text).toBe('Uno\n\n\n\nTres\n\nDos')
    expect(paragraphOf(dropped)).toBe('Dos')
  })

  it('lo acompaña cuando se corta, se pega pegado a otro párrafo y después se separa', () => {
    const start = { text: 'Uno\n\nDos\n\nTres', anchor: anchorOn('Uno\n\nDos\n\nTres', 'Dos') }
    const cut = edit(start, { from: 5, to: 8 }, false)
    const pasted = edit(cut, { from: 0, insert: 'Dos' }, false)
    const split = edit(pasted, { from: 3, insert: '\n\n' }, false)

    expect(split.text).toBe('Dos\n\nUno\n\n\n\nTres')
    expect(paragraphOf(split)).toBe('Dos')
  })

  it('soltado pegado al final de otro párrafo, al separarlo se va con su texto', () => {
    const dropped = edit(
      second(),
      [
        { from: at('Uno') + 3, insert: SECOND },
        { from: at('Dos'), to: at('\n\nTres') }
      ],
      false
    )

    expect(paragraphOf(dropped)).toBe(`Uno${SECOND}`)

    const entered = edit(dropped, { from: 3, insert: '\n' })
    const split = edit(entered, { from: 4, insert: '\n' })

    expect(paragraphOf(split)).toBe(SECOND)
  })

  it('vuelve cuando se escribe de nuevo donde estaba', () => {
    const emptied = edit(second(), { from: at('Dos'), to: at('\n\nTres') })
    const typed = edit(emptied, { from: at('Dos'), insert: 'O' })

    expect(paragraphOf(typed)).toBe('O')
    expect(typed.anchor.removed).toBe(false)
  })

  it.each(['Dos', 'Tres'])(
    'cortar toda la nota y pegarla en el mismo lugar deja el pedido en "%s"',
    (paragraph) => {
      const text = 'Uno\n\nDos\n\nTres'
      const start = { text, anchor: anchorOn(text, paragraph) }
      const cut = edit(start, { from: 0, to: text.length }, false)
      const pasted = edit(cut, { from: 0, insert: text })

      expect(paragraphOf(pasted)).toBe(paragraph)
      expect(pasted.anchor).toMatchObject({ original: paragraph, removed: false })
    }
  )

  it('cortar un tramo que empieza antes y pegarlo en el hueco no cambia de párrafo', () => {
    const text = 'Cero\n\nUno\n\nDos\n\nTres'
    const part = 'Uno\n\nDos'
    const from = at(part, text)
    const start = { text, anchor: anchorOn(text, 'Dos') }
    const cut = edit(start, { from, to: from + part.length }, false)

    expect(cut.text).toBe('Cero\n\n\n\nTres')

    const pasted = edit(cut, { from, insert: part })

    expect(pasted.text).toBe(text)
    expect(paragraphOf(pasted)).toBe('Dos')
    expect(pasted.anchor).toMatchObject({ original: 'Dos', removed: false })
  })

  it('no pasa al párrafo que ocupa su lugar', () => {
    const deleted = edit(second(), { from: at('Dos'), to: at('Tres') })
    const typed = edit(deleted, { from: at('Tres', deleted.text), insert: 'x' })

    expect(paragraphOf(typed)).toBeUndefined()
    expect(typed.anchor.removed).toBe(true)
  })

  it('borrar un párrafo igual a otro no salta al que queda', () => {
    const text = 'igual\n\nigual'
    const doc = { text, anchor: { from: 0, to: 5, original: 'igual', removed: false } }

    expect(edit(doc, { from: 0, to: 7 }).anchor.removed).toBe(true)
  })
})
