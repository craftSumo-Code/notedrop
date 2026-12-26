import { describe, expect, it } from 'vitest'
import { chooseAgent } from './choose'

const agents = [
  {
    name: 'Resumidor',
    instructions:
      'Resumí el párrafo en una sola oración. Usá mis palabras y no agregues datos que no estén en la nota.'
  },
  {
    name: 'Corrector',
    instructions: 'Corregí la ortografía y la puntuación, sin cambiar lo que dice.'
  },
  { name: 'Ideas', instructions: 'Proponé opciones para decidir lo que falta.' },
  { name: 'Organizador', instructions: 'Pasá el texto a una checklist.' }
]

function chosenName(prompt: string): string | undefined {
  return chooseAgent(prompt, agents)?.name
}

describe('elección del agente', () => {
  it.each([
    ['Resumí esto', 'Resumidor'],
    ['Corregí la ortografía', 'Corrector'],
    ['Proponé tres criterios', 'Ideas'],
    ['Pasalo a una checklist', 'Organizador']
  ])('"%s" va a %s', (prompt, name) => {
    expect(chosenName(prompt)).toBe(name)
  })

  it.each([
    ['resumilo', 'Resumidor'],
    ['RESUMIR', 'Resumidor'],
    ['corregi', 'Corrector'],
    ['Corregilo', 'Corrector'],
    ['ortografia', 'Corrector'],
    ['PUNTUACIÓN', 'Corrector'],
    ['proponer algo', 'Ideas'],
    ['pasalo', 'Organizador']
  ])('no mira mayúsculas, acentos ni terminaciones: "%s"', (prompt, name) => {
    expect(chosenName(prompt)).toBe(name)
  })

  it('lee igual un acento escrito como carácter aparte', () => {
    expect(chosenName('Corregí'.normalize('NFD'))).toBe('Corrector')
  })

  it('no confunde la ñ con la n', () => {
    const owner = [{ name: 'Dueño', instructions: 'Buscá quién firma.' }]

    expect(chooseAgent('hablar con el dueño', owner)?.name).toBe('Dueño')
    expect(chooseAgent('hablar con el dueno', owner)).toBeNull()
  })

  it.each(['Traducilo al inglés', 'mirá el texto de la nota', 'que no sea esto', '¿?'])(
    'sin coincidencia no elige ninguno: "%s"',
    (prompt) => {
      expect(chooseAgent(prompt, agents)).toBeNull()
    }
  )

  it('los demostrativos no cuentan como coincidencia', () => {
    expect(chosenName('Proponé un título para este párrafo')).toBe('Ideas')
    expect(chooseAgent('Traducí este párrafo al inglés', agents)).toBeNull()
  })

  it('sin agentes no elige ninguno', () => {
    expect(chooseAgent('Resumí esto', [])).toBeNull()
  })

  it('una palabra corta solo coincide entera', () => {
    const short = [{ name: 'Editor', instructions: 'Mejorá el tono.' }]

    expect(chooseAgent('dame', short)).toBeNull()
    expect(chooseAgent('me gusta', short)).toBeNull()
    expect(chooseAgent('otro tono', short)?.name).toBe('Editor')
  })

  it('el nombre pesa más que las instrucciones', () => {
    const list = [
      { name: 'Uno', instructions: 'Traducí lo que haya.' },
      { name: 'Traductor', instructions: 'Al inglés.' }
    ]

    expect(chooseAgent('Traducilo', list)?.name).toBe('Traductor')
  })

  it('en un empate gana el primero de la lista', () => {
    const first = { name: 'Uno', instructions: 'Acortá.' }
    const second = { name: 'Dos', instructions: 'Acortá.' }

    expect(chooseAgent('acortalo', [first, second])).toBe(first)
    expect(chooseAgent('acortalo', [second, first])).toBe(second)
  })
})
