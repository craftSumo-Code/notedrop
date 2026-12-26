import { describe, expect, it } from 'vitest'
import { textChange } from './textareaEdit'

describe('textChange', () => {
  it('inserta solo el marcador nuevo', () => {
    expect(textChange('1. a', '1. a\n2. ', 4)).toEqual({ from: 4, to: 4, insert: '\n2. ' })
  })

  it('empieza en el cursor aunque el texto que sigue coincida', () => {
    expect(textChange('1. a\n2. b', '1. a\n2. \n3. b', 4)).toEqual({
      from: 4,
      to: 6,
      insert: '\n2. \n3'
    })
  })

  it('borra sin insertar nada', () => {
    expect(textChange('- a\n- \nfin', '- a\n\nfin', 6)).toEqual({ from: 4, to: 6, insert: '' })
  })

  it('no cambia nada si los textos son iguales', () => {
    expect(textChange('hola', 'hola', 4)).toEqual({ from: 4, to: 4, insert: '' })
  })
})
