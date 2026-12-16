import { describe, expect, it } from 'vitest'
import { continueList } from './lists'

describe('continueList (QA)', () => {
  it('given un ítem "99." when Enter then pasa a "100."', () => {
    expect(continueList('99. a', 5)).toEqual({ text: '99. a\n100. ', caret: 11 })
  })

  it('given "1) a" when Enter then continúa con "2) "', () => {
    expect(continueList('1) a', 4)).toEqual({ text: '1) a\n2) ', caret: 8 })
  })

  it('given "9. a" seguido de "10. b" when Enter al final de a then renumera 10->11', () => {
    expect(continueList('9. a\n10. b', 4)?.text).toBe('9. a\n10. \n11. b')
  })

  it('given texto normal when Enter then null', () => {
    expect(continueList('hola mundo\notra', 10)).toBeNull()
    expect(continueList('# titulo', 8)).toBeNull()
    expect(continueList('> cita', 6)).toBeNull()
    expect(continueList('**negrita**', 11)).toBeNull()
    expect(continueList('2024', 4)).toBeNull()
    expect(continueList('1.', 2)).toBeNull()
  })

  it('given sangría con tab when Enter then conserva el tab', () => {
    expect(continueList('\t1. a', 5)).toEqual({ text: '\t1. a\n\t2. ', caret: 10 })
  })

  it('given anidado con saltos de nivel when Enter en el hijo then no toca al padre siguiente', () => {
    expect(continueList('1. a\n   1. b\n2. c', 12)?.text).toBe('1. a\n   1. b\n   2. \n2. c')
  })

  it('given nieto entre hijos when Enter en hijo then renumera hijos y salta nietos', () => {
    const t = '1. a\n   1. b\n      1. n\n   2. c\n2. d'
    expect(continueList(t, 12)?.text).toBe('1. a\n   1. b\n   2. \n      1. n\n   3. c\n2. d')
  })

  it('given ítem vacío anidado when Enter then deja la línea vacía y cursor en ella', () => {
    expect(continueList('1. a\n   2. ', 11)).toEqual({ text: '1. a\n', caret: 5 })
  })

  it('given ítem vacío en medio when Enter then no rompe lo de abajo', () => {
    expect(continueList('1. a\n2. \n3. c', 8)).toEqual({ text: '1. a\n\n3. c', caret: 5 })
  })

  it('given cursor al inicio del contenido when Enter then el texto baja al nuevo ítem', () => {
    expect(continueList('1. hola', 3)).toEqual({ text: '1. \n2. hola', caret: 7 })
  })

  it('given item numerado y bullet mezclados al mismo nivel when renumera then no cruza', () => {
    expect(continueList('1. a\n- b\n2. c', 4)?.text).toBe('1. a\n2. \n- b\n2. c')
  })

  it('given CRLF when Enter then no rompe', () => {
    const r = continueList('1. a\r\n2. b', 4)
    expect(r?.text.startsWith('1. a\n2. ')).toBe(true)
  })
})
