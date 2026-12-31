import { history, insertNewline, redo, undo } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import type { Command, EditorView } from '@codemirror/view'
import type { ChangeSpec, Transaction, TransactionSpec } from '@codemirror/state'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { RequestStatus } from '../../../../shared/types'
import { replaceText } from '../../lib/editorText'
import { spansOf } from '../../lib/requestMarks'
import {
  blocksHistory,
  configureRequests,
  lockedSpans,
  markReports,
  paragraphRequests,
  requestsField,
  selectedTexts,
  writeSpot
} from './paragraphRequests'
import type { NoteRequest } from './paragraphRequests'

beforeAll(() => {
  // The only thing the state asks of the page: where to draw each row
  vi.stubGlobal('document', { createElement: () => ({ dataset: {}, className: '' }) })
})
afterAll(() => vi.unstubAllGlobals())

const LOCKED = 'Bloqueado\nen dos líneas'
const TEXT = `Arriba\n\n${LOCKED}\n\nAbajo`
const from = TEXT.indexOf(LOCKED)
const to = from + LOCKED.length

function request(
  original: string,
  status: RequestStatus = 'working',
  line = 1,
  id = original
): NoteRequest {
  return {
    id,
    original,
    status,
    line,
    result: null,
    error: null,
    prompt: 'Resumí',
    agentName: 'Resumidor',
    startedAt: 0
  }
}

function open(doc = TEXT, items = [request(LOCKED, 'working', 3)]): EditorState {
  const state = EditorState.create({ doc, extensions: [history(), paragraphRequests] })
  return configure(state, items)
}

function configure(state: EditorState, items: NoteRequest[]): EditorState {
  return state.update({ effects: configureRequests.of({ enabled: true, items }) }).state
}

const apply = (state: EditorState, spec: TransactionSpec): EditorState => state.update(spec).state

const change = (state: EditorState, changes: ChangeSpec, userEvent = 'input'): EditorState =>
  apply(state, { changes, userEvent })

const textOf = (state: EditorState): string => state.doc.toString()
const lockedTexts = (state: EditorState): string[] => lockedSpans(state).map((span) => span.text)

/** Runs a command of the editor as it would with a view. */
function run(state: EditorState, command: Command): Transaction | undefined {
  let dispatched: Transaction | undefined
  const dispatch = (tr: Transaction): void => {
    dispatched = tr
  }
  command({ state, dispatch } as unknown as EditorView)
  return dispatched
}

describe('qué queda bloqueado', () => {
  it('los párrafos de los pedidos en curso o para revisar, no los borradores', () => {
    const items = [
      request('Arriba', 'draft', 1),
      request(LOCKED, 'working', 3),
      request('Abajo', 'review', 6)
    ]

    expect(lockedTexts(open(TEXT, items))).toEqual([LOCKED, 'Abajo'])
  })

  it('no bloquea lo que está en la línea guardada si el texto ya no es ese', () => {
    expect(lockedTexts(open(TEXT, [request('Otra cosa', 'working', 3)]))).toEqual([])
  })

  it('un borrador ubicado solo por su línea no bloquea ese párrafo al enviarse', () => {
    const draft = open(TEXT, [request('Otra cosa', 'draft', 3)])

    expect(lockedTexts(configure(draft, [request('Otra cosa', 'working', 3)]))).toEqual([])
  })

  it('sigue bloqueado el borrador que se corrigió justo antes de que llegara el envío', () => {
    const draft = open(TEXT, [request(LOCKED, 'draft', 3)])
    const typed = change(draft, { from: to, insert: ' y más' })

    const sent = configure(typed, [request(LOCKED, 'working', 3)])

    expect(lockedTexts(sent)).toEqual([`${LOCKED} y más`])
  })

  it('se levanta cuando vuelve a borrador', () => {
    const state = configure(open(), [request(LOCKED, 'draft', 3)])

    expect(textOf(change(state, { from, insert: 'x' }))).toContain(`x${LOCKED}`)
  })
})

describe('no se puede cambiar un párrafo bloqueado', () => {
  it.each([
    ['escribir dentro', { from: from + 3, insert: 'x' }],
    ['pegar varias líneas dentro', { from: from + 3, insert: 'a\n\nb' }],
    ['borrar un carácter', { from: from + 3, to: from + 4 }],
    ['borrar una parte', { from, to: from + 5 }],
    ['escribir al principio', { from, insert: 'x' }],
    ['escribir al final', { from: to, insert: ' ' }],
    ['unirlo con el de arriba', { from: from - 1, to: from }],
    ['unirlo con el de abajo', { from: to, to: to + 1 }],
    ['escribir en la línea en blanco de arriba', { from: from - 1, insert: 'x' }],
    ['escribir en la línea en blanco de abajo', { from: to + 1, insert: 'x' }],
    ['Enter al final', { from: to, insert: '\n' }],
    ['abrir un bloque de código que lo englobe', { from: 0, insert: '```\n' }]
  ])('%s', (_, changes) => {
    expect(textOf(change(open(), changes))).toBe(TEXT)
  })

  it('arrastrarlo a otro lado se rechaza entero', () => {
    const state = open()
    const moved = change(
      state,
      [
        { from, to },
        { from: TEXT.length, insert: `\n\n${LOCKED}` }
      ],
      'move.drop'
    )

    expect(textOf(moved)).toBe(TEXT)
  })

  it('tampoco cuando el siguiente párrafo dice lo mismo y ocuparía su lugar', () => {
    const state = open('igual\n\nigual', [request('igual', 'working', 1)])

    expect(textOf(change(state, { from: 0, to: 7 }))).toBe('igual\n\nigual')
  })

  it('un texto que llega de afuera sí entra', () => {
    const state = open()

    const next = apply(state, replaceText(state, 'Otro texto'))

    expect(textOf(next)).toBe('Otro texto')
  })
})

describe('el resto de la nota se edita normal', () => {
  it('escribir arriba mueve el bloqueo sin romperlo', () => {
    const state = change(open(), { from: 0, insert: 'Nuevo\n\n' })

    expect(textOf(state)).toBe(`Nuevo\n\n${TEXT}`)
    expect(lockedSpans(state)).toMatchObject([{ text: LOCKED, line: 5 }])
  })

  it('escribir en los párrafos vecinos y agregar líneas en blanco', () => {
    let state = change(open(), { from: 'Arriba'.length, insert: ' del todo' })
    state = change(state, { from: textOf(state).length, insert: ' del todo' })
    state = change(state, { from: textOf(state).indexOf(LOCKED) - 1, insert: '\n' })

    expect(textOf(state)).toBe(`Arriba del todo\n\n\n${LOCKED}\n\nAbajo del todo`)
    expect(lockedTexts(state)).toEqual([LOCKED])
  })

  it('pegar un párrafo nuevo pegado al final, con su línea en blanco', () => {
    const state = change(open(), { from: to, insert: '\n\nNuevo' })

    expect(textOf(state)).toBe(`Arriba\n\n${LOCKED}\n\nNuevo\n\nAbajo`)
    expect(lockedTexts(state)).toEqual([LOCKED])
  })

  it('Enter al final del último párrafo deja seguir escribiendo debajo', () => {
    let state = open(LOCKED, [request(LOCKED)])
    state = apply(state, { selection: { anchor: state.doc.length } })
    state = run(state, insertNewline)!.state
    state = run(state, insertNewline)!.state
    state = change(state, { from: state.doc.length, insert: 'Nuevo' })

    expect(textOf(state)).toBe(`${LOCKED}\n\nNuevo`)
    expect(lockedTexts(state)).toEqual([LOCKED])
  })
})

describe('borrar una selección con párrafos bloqueados', () => {
  const erase = (state: EditorState, start: number, end: number, insert = ''): EditorState =>
    apply(state, {
      changes: { from: start, to: end, insert },
      selection: { anchor: start + insert.length },
      userEvent: insert ? 'input.type' : 'delete.selection'
    })

  it('seleccionar todo y borrar deja solo el bloqueado', () => {
    const state = erase(open(), 0, TEXT.length)

    expect(textOf(state)).toBe(LOCKED)
    expect(lockedTexts(state)).toEqual([LOCKED])
  })

  it('seleccionar todo y escribir pone lo nuevo antes, y se sigue escribiendo ahí', () => {
    let state = erase(open(), 0, TEXT.length, 'h')
    state = apply(state, state.replaceSelection('ola'))

    expect(textOf(state)).toBe(`hola\n\n${LOCKED}`)
  })

  it('también cuando el bloqueado es el primero de la nota', () => {
    const doc = `${LOCKED}\n\nAbajo`

    const state = erase(open(doc, [request(LOCKED)]), 0, doc.length, 'Nuevo')

    expect(textOf(state)).toBe(`Nuevo\n\n${LOCKED}`)
    expect(state.selection.main.head).toBe('Nuevo'.length)
  })

  it('varios bloqueados quedan separados', () => {
    const items = [request(LOCKED, 'working', 3), request('Abajo', 'review', 6)]
    const doc = `${TEXT}\n\nFin`

    const state = erase(open(doc, items), 0, doc.length)

    expect(textOf(state)).toBe(`${LOCKED}\n\nAbajo`)
    expect(lockedTexts(state)).toEqual([LOCKED, 'Abajo'])
  })

  it('de una selección que empieza adentro se borra solo lo de afuera', () => {
    const state = erase(open(), from + 3, TEXT.length - 2)

    expect(textOf(state)).toBe(`Arriba\n\n${LOCKED}\n\njo`)
  })

  it('de una selección que termina adentro se borra solo lo de afuera', () => {
    const state = erase(open(), 2, from + 3)

    expect(textOf(state)).toBe(`Ar\n\n${LOCKED}\n\nAbajo`)
    expect(state.selection.main.head).toBe(2)
  })

  it('cortar borra lo de afuera y conserva el bloqueado', () => {
    const state = change(open(), { from: 0, to: TEXT.length }, 'delete.cut')

    expect(textOf(state)).toBe(LOCKED)
  })

  it('una selección solo del bloqueado y sus saltos de línea no cambia nada', () => {
    expect(textOf(erase(open(), from, to + 1))).toBe(TEXT)
    expect(textOf(erase(open(), from, to + 1, 'x'))).toBe(TEXT)
  })
})

describe('deshacer y rehacer', () => {
  const written = (): EditorState => change(open(), { from: 0, insert: 'Nuevo ' })

  it('se frenan mientras haya pedidos en curso o para revisar', () => {
    const tr = run(written(), undo)!

    expect(tr.docChanged).toBe(true)
    expect(blocksHistory(tr)).toBe(true)
    expect(blocksHistory(run(configure(written(), [request(LOCKED, 'review', 3)]), undo)!)).toBe(
      true
    )
  })

  it('vuelven cuando no queda nada bloqueado', () => {
    const free = configure(written(), [request(LOCKED, 'draft', 3)])

    const undone = run(free, undo)!
    expect(blocksHistory(undone)).toBe(false)
    expect(textOf(undone.state)).toBe(TEXT)

    const redone = run(undone.state, redo)!
    expect(blocksHistory(redone)).toBe(false)
  })

  it('rehacer también se frena', () => {
    const free = configure(written(), [])
    const undone = run(free, undo)!.state
    const locked = configure(undone, [request(LOCKED, 'working', 3)])

    expect(blocksHistory(run(locked, redo)!)).toBe(true)
  })

  it('no frena lo que se escribe', () => {
    expect(blocksHistory(open().update({ changes: { from: 0, insert: 'x' } }))).toBe(false)
  })
})

describe('markReports', () => {
  it('informa los enviados solo con su línea y nunca como borrados', () => {
    const items = [
      request('Arriba', 'draft', 1),
      request(LOCKED, 'working', 3),
      request('Abajo', 'review', 6)
    ]

    const state = change(open(TEXT, items), { from: 0, insert: 'Nuevo\n\n' })

    expect(markReports(state)).toEqual([
      { id: 'Arriba', removed: false, place: { line: 3, original: 'Arriba' } },
      { id: LOCKED, removed: false, place: { line: 5 } },
      { id: 'Abajo', removed: false, place: { line: 8 } }
    ])
  })

  it('no informa un enviado cuyo párrafo no está', () => {
    expect(markReports(open(TEXT, [request('No está', 'working', 1)]))).toEqual([])
  })

  it('el pedido en curso conserva su marca después de editar alrededor', () => {
    const state = change(open(), { from: 0, insert: 'Uno\n\n' })
    const [mark] = state.field(requestsField).marks.values()

    expect(spansOf(textOf(state)).find((span) => span.from === mark.from)?.text).toBe(LOCKED)
  })
})

describe('el texto seleccionado para pedir algo', () => {
  const selected = (state: EditorState, anchor: number, head: number): string[] => {
    const found = selectedTexts(apply(state, { selection: { anchor, head } }))
    return found.map((text) => textOf(state).slice(text.from, text.to))
  }

  it('sin selección, o sin texto en ella, no hay', () => {
    const state = open(TEXT, [])

    expect(selected(state, 2, 2)).toEqual([])
    expect(selected(state, from - 2, from)).toEqual([])
  })

  it('es la parte elegida de cada párrafo, en cualquier sentido', () => {
    const state = open(TEXT, [])

    expect(selected(state, 1, 3)).toEqual(['rr'])
    expect(selected(state, to + 4, from + 3)).toEqual([LOCKED.slice(3), 'Ab'])
  })

  it('saltea los párrafos que ya tienen un pedido', () => {
    expect(selected(open(), from, to)).toEqual([])
    expect(selected(open(), from, TEXT.length)).toEqual(['Abajo'])
  })

  it('en la papelera no hay', () => {
    const state = open(TEXT, [])
    const trashed = apply(state, { effects: configureRequests.of({ enabled: false, items: [] }) })

    expect(selected(trashed, 0, 3)).toEqual([])
  })
})

describe('dónde va la idea para un texto nuevo', () => {
  // The caret is at the "|"
  const place = (marked: string, items: NoteRequest[] = []): [string, string] => {
    const pos = marked.indexOf('|')
    const state = open(marked.replace('|', ''), items)
    const { from, to, before, after, idea } = writeSpot(state, pos)
    const changes = { from, to, insert: `${before}IDEA${after}` }
    return [idea, state.update({ changes }).state.doc.toString()]
  }

  it.each([
    ['en una nota vacía', '|', '', 'IDEA'],
    ['en un renglón en blanco', 'Uno\n\n|\n\nDos', '', 'Uno\n\nIDEA\n\nDos'],
    ['pegado a otros párrafos', 'Uno\n|\nDos', '', 'Uno\n\nIDEA\n\nDos'],
    ['la oración ya escrita', 'Uno\n\nUn cuento |\n\nDos', 'Un cuento', 'Uno\n\nIDEA\n\nDos'],
    ['debajo de un título', '## Un cuento|\nDos', '', '## Un cuento\nDos\n\nIDEA'],
    ['debajo de un título solo', '## Un cuento|', 'Un cuento', '## Un cuento\n\nIDEA'],
    ['debajo de un párrafo largo', 'Uno|\ndos\n\nTres', '', 'Uno\ndos\n\nIDEA\n\nTres']
  ])('%s', (_name, marked, idea, text) => {
    expect(place(marked)).toEqual([idea, text])
  })

  it('reemplaza la oración si se la completa y la deja si se pide otra cosa', () => {
    const state = open('Un cuento', [])
    expect(writeSpot(state, 0, 'Un cuento de ratones')).toMatchObject({ from: 0, to: 9 })
    for (const other of ['Una carta', 'Un cuentones', 'Leer Un cuento']) {
      expect(writeSpot(state, 0, other)).toMatchObject({ from: 9, to: 9, before: '\n\n' })
    }
    // Trying again after a failure, with the idea already in the note
    expect(writeSpot(state, 0, 'Una carta', 'Un cuento')).toMatchObject({ from: 0, to: 9 })
  })

  it('no reemplaza un párrafo que ya tiene un pedido', () => {
    expect(place('Uno|', [request('Uno', 'draft')])).toEqual(['', 'Uno\n\nIDEA'])
  })
})
