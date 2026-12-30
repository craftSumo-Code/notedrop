import { describe, expect, it } from 'vitest'
import { draftsAfterTask, isTask, lockedLines, setTask } from './toggleTask'

const text = (...lines: string[]): string => lines.join('\n')

describe('setTask', () => {
  it('marca y desmarca solo la tarea de ese lugar', () => {
    const body = text('# Lista', '- [ ] igual', '- [ ] igual', '- [X] otra')

    expect(setTask(body, { line: 3, column: 1 }, true)).toBe(
      text('# Lista', '- [ ] igual', '- [x] igual', '- [X] otra')
    )
    expect(setTask(body, { line: 4, column: 1 }, false)).toBe(
      text('# Lista', '- [ ] igual', '- [ ] igual', '- [ ] otra')
    )
  })

  it('encuentra las numeradas, anidadas, en citas y con otra lista en la misma línea', () => {
    expect(setTask('10) [ ] a', { line: 1, column: 1 }, true)).toBe('10) [x] a')
    expect(setTask('- a\n\t* [ ] b', { line: 2, column: 2 }, true)).toBe('- a\n\t* [x] b')
    expect(setTask('> + [ ] a', { line: 1, column: 3 }, true)).toBe('> + [x] a')
    expect(setTask('- - [ ] a', { line: 1, column: 3 }, true)).toBe('- - [x] a')
    expect(setTask('> -\n>   [ ] a', { line: 1, column: 3 }, true)).toBe('> -\n>   [x] a')
  })

  it('no toca otros corchetes del texto', () => {
    expect(setTask('- [ ] ver [x] y [ ]', { line: 1, column: 1 }, true)).toBe('- [x] ver [x] y [ ]')
  })

  it('acepta saltos de línea de Windows', () => {
    expect(setTask('a\r\n\r\n- [ ] b', { line: 3, column: 1 }, true)).toBe('a\n\n- [x] b')
  })

  it('sin una tarea ahí, deja el texto como está', () => {
    for (const line of [1, 2, 9]) {
      expect(setTask('- a\r\ntexto', { line, column: 1 }, true)).toBe('- a\r\ntexto')
      expect(isTask('- a\r\ntexto', { line, column: 1 })).toBe(false)
    }
    expect(isTask('- [ ] a', { line: 1, column: 1 })).toBe(true)
  })
})

const BODY = text('- [ ] uno', '- [ ] dos', '', 'texto', '', '- [ ] tres')
const LIST = text('- [ ] uno', '- [ ] dos')

describe('lockedLines', () => {
  it('bloquea el párrafo de un pedido enviado, no el de un borrador', () => {
    const isLocked = lockedLines(BODY, [
      { id: 'a', line: 1, original: LIST, status: 'working' },
      { id: 'b', line: 6, original: '- [ ] tres', status: 'draft' }
    ])
    expect([1, 2, 3, 4, 6].map(isLocked)).toEqual([true, true, false, false, false])
  })

  it('no bloquea nada si el texto que se envió ya no está', () => {
    const isLocked = lockedLines(BODY, [{ id: 'a', line: 1, original: 'otro', status: 'review' }])
    expect(isLocked(1)).toBe(false)
  })
})

describe('draftsAfterTask', () => {
  it('actualiza el texto de los borradores de ese párrafo y de ningún otro', () => {
    const place = { line: 2, column: 1 }
    const after = setTask(BODY, place, true)
    const reports = draftsAfterTask(BODY, after, place, [
      { id: 'a', line: 1, original: LIST, status: 'draft' },
      { id: 'b', line: 6, original: '- [ ] tres', status: 'draft' }
    ])
    expect(reports).toEqual([
      { id: 'a', removed: false, place: { line: 1, original: '- [ ] uno\n- [x] dos' } }
    ])
  })
})
