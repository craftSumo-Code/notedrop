import { describe, expect, it } from 'vitest'
import { applyCommand, filterCommands, slashCommands, slashQuery } from './slash'

const h2 = slashCommands.find((c) => c.id === 'h2')!
const code = slashCommands.find((c) => c.id === 'code')!

describe('slashQuery', () => {
  it('detecta la barra al inicio de la línea', () => {
    expect(slashQuery('hola\n/ti', 8)).toEqual({ start: 5, query: 'ti' })
  })

  it('detecta la barra después de un espacio', () => {
    expect(slashQuery('texto /', 7)).toEqual({ start: 6, query: '' })
  })

  it('ignora barras dentro de palabras o rutas', () => {
    expect(slashQuery('a/b', 3)).toBeNull()
    expect(slashQuery('ver /usr/bin', 12)).toBeNull()
  })

  it('se cierra cuando hay un espacio después de la consulta', () => {
    expect(slashQuery('/titulo ', 8)).toBeNull()
  })
})

describe('filterCommands', () => {
  it('sin consulta muestra todos', () => {
    expect(filterCommands('')).toHaveLength(slashCommands.length)
  })

  it('busca por nombre sin tildes y por palabra clave en inglés', () => {
    expect(filterCommands('titulo').map((c) => c.id)).toEqual(['h1', 'h2', 'h3', 'h4'])
    expect(filterCommands('quote').map((c) => c.id)).toEqual(['quote'])
  })
})

describe('Redactar con IA en el menú', () => {
  it.each([
    ['', 'write'],
    ['red', 'write'],
    ['en', 'link'],
    ['co', 'code'],
    ['c', 'quote']
  ])('con "/%s" la primera opción es %s', (query, id) => {
    expect(filterCommands(query)[0].id).toBe(id)
  })
})

describe('applyCommand', () => {
  it('reemplaza /consulta por el snippet y deja el cursor al final', () => {
    expect(applyCommand('hola\n/ti', 5, 8, h2)).toEqual({ text: 'hola\n## ', caret: 8 })
  })

  it('ubica el cursor donde marca el snippet y respeta el texto siguiente', () => {
    expect(applyCommand('/co fin', 0, 3, code)).toEqual({ text: '```\n\n``` fin', caret: 3 })
  })
})
