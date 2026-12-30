import { describe, expect, it } from 'vitest'
import { continueList } from './lists'

describe('continueList', () => {
  it('Enter en un ítem enumerado con contenido pasa al número siguiente', () => {
    expect(continueList('1. uno', 6)).toEqual({ text: '1. uno\n2. ', caret: 10 })
    expect(continueList('hola\n9. nueve', 13)).toEqual({ text: 'hola\n9. nueve\n10. ', caret: 18 })
  })

  it('Enter en un ítem vacío sale de la lista y quita el prefijo', () => {
    expect(continueList('1. uno\n2. ', 10)).toEqual({ text: '1. uno\n', caret: 7 })
    expect(continueList('- ', 2)).toEqual({ text: '', caret: 0 })
  })

  it('respeta la indentación y numera dentro del nivel', () => {
    expect(continueList('1. a\n   1. b', 12)).toEqual({ text: '1. a\n   1. b\n   2. ', caret: 19 })
  })

  it('renumera los ítems siguientes del mismo nivel al insertar en medio', () => {
    expect(continueList('1. a\n2. b\n3. c', 4)).toEqual({ text: '1. a\n2. \n3. b\n4. c', caret: 8 })
  })

  it('no toca los ítems anidados ni lo que está fuera de la lista al renumerar', () => {
    const text = '1. a\n   1. x\n2. b\n\n2. otra'
    expect(continueList(text, 4)?.text).toBe('1. a\n2. \n   1. x\n3. b\n\n2. otra')
  })

  it('al renumerar se detiene en un ítem de otro tipo', () => {
    expect(continueList('1. a\n2. b\n- c\n3. d', 4)?.text).toBe('1. a\n2. \n3. b\n- c\n3. d')
  })

  it('Enter en medio del texto mueve el resto al nuevo ítem', () => {
    expect(continueList('1. hola mundo', 7)).toEqual({ text: '1. hola\n2.  mundo', caret: 11 })
  })

  it('continúa viñetas con el mismo símbolo', () => {
    expect(continueList('- uno', 5)).toEqual({ text: '- uno\n- ', caret: 8 })
    expect(continueList('  * uno', 7)).toEqual({ text: '  * uno\n  * ', caret: 12 })
  })

  it('después de una tarea sigue otra sin marcar', () => {
    expect(continueList('- [ ] uno', 9)).toEqual({ text: '- [ ] uno\n- [ ] ', caret: 16 })
    expect(continueList('  * [x] uno', 11)?.text).toBe('  * [x] uno\n  * [ ] ')
    expect(continueList('1. [X] a\n2. [ ] b', 8)?.text).toBe('1. [X] a\n2. [ ] \n3. [ ] b')
    expect(continueList('- [x] uno dos', 9)?.text).toBe('- [x] uno\n- [ ]  dos')
  })

  it('Enter en una tarea vacía sale de la lista', () => {
    expect(continueList('- [ ] uno\n- [ ] ', 16)).toEqual({ text: '- [ ] uno\n', caret: 10 })
    expect(continueList('- [ ] ', 5)).toEqual({ text: '', caret: 0 })
    expect(continueList('- [ ]', 5)).toEqual({ text: '', caret: 0 })
  })

  it('no toma por casilla otros corchetes', () => {
    expect(continueList('- [x](url)', 10)?.text).toBe('- [x](url)\n- ')
    expect(continueList('- a [ ] b', 9)?.text).toBe('- a [ ] b\n- ')
  })

  it('devuelve null fuera de una lista o con el cursor dentro del prefijo', () => {
    expect(continueList('hola', 4)).toBeNull()
    expect(continueList('', 0)).toBeNull()
    expect(continueList('---', 3)).toBeNull()
    expect(continueList('1.sin espacio', 13)).toBeNull()
    expect(continueList('1. uno', 1)).toBeNull()
  })
})
