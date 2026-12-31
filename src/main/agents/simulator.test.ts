import { describe, expect, it } from 'vitest'
import { createSimulator, delayFactor } from './simulator'

const propose = (agentName: string, text: string): Promise<string> =>
  createSimulator().propose(
    { agentId: null, agentName, prompt: 'Pedido', text, instructions: '' },
    new AbortController().signal
  )

describe('simulador de agentes', () => {
  it.each([
    ['Corrector', 5_000],
    ['Resumidor', 8_000],
    ['Ideas', 12_000],
    ['Organizador', 15_000],
    ['General', 10_000],
    ['resumidor', 10_000],
    ['Traductor', 10_000],
    ['constructor', 10_000]
  ])('%s tarda %i ms', (name, delay) => {
    expect(createSimulator().durationOf(name)).toBe(delay)
  })

  it('el factor multiplica las demoras', () => {
    expect(createSimulator(0.01).durationOf('Organizador')).toBe(150)
    expect(createSimulator(2).durationOf('Traductor')).toBe(20_000)
    expect(createSimulator(0.00033).durationOf('Corrector')).toBe(2)
    expect(createSimulator(0).durationOf('Ideas')).toBe(0)
  })

  it.each([
    ['0.1', 0.1],
    [' 3 ', 3],
    ['0', 0],
    [undefined, 1],
    ['', 1],
    ['  ', 1],
    ['rápido', 1],
    ['-1', 1],
    ['Infinity', 1],
    ['1,5', 1],
    ['1e400', 1]
  ])('la variable %j da el factor %d', (value, factor) => {
    expect(delayFactor(value)).toBe(factor)
  })

  it.each([
    ['La primera. La segunda.', 'La primera.'],
    ['¿Salimos hoy? Sí', '¿Salimos hoy?'],
    ['¡Ya! Después', '¡Ya!'],
    ['Sin punto\nOtra línea', 'Sin punto'],
    ['La versión 3.5 sale hoy. Listo', 'La versión 3.5 sale hoy.'],
    ['Una sola oración', 'Una sola oración'],
    [
      'uno dos tres cuatro cinco seis siete ocho nueve diez once doce',
      'uno dos tres cuatro cinco seis siete ocho nueve diez once doce'
    ],
    [
      'uno dos tres cuatro cinco seis  siete ocho nueve diez once doce trece. Otra',
      'uno dos tres cuatro cinco seis siete ocho nueve diez once doce'
    ]
  ])('Resumidor, con %j', async (text, proposal) => {
    expect(await propose('Resumidor', text)).toBe(proposal)
  })

  it.each([
    ['tendrian q venir', 'tendrían que venir'],
    ['Tendrian razón. Q suerte', 'Tendrían razón. Que suerte'],
    ['q, (q) y q.\nq', 'que, (que) y que.\nque'],
    ['quizás aquí tendrianlo IQ q2 qué', 'quizás aquí tendrianlo IQ q2 qué'],
    ['Nada que corregir', 'Nada que corregir']
  ])('Corrector, con %j', async (text, proposal) => {
    expect(await propose('Corrector', text)).toBe(proposal)
  })

  it('Ideas agrega tres opciones numeradas debajo del texto', async () => {
    expect(await propose('Ideas', 'Falta decidir el nombre\ny el color')).toBe(
      'Falta decidir el nombre\ny el color\n1. Versión más corta\n2. Versión más formal\n3. Versión con un ejemplo'
    )
  })

  it('Redactor deja la idea y avisa que es un texto de prueba', async () => {
    const proposal = await propose('Redactor', 'Un cuento')
    expect(proposal).toMatch(/^Un cuento\n\nEste es un texto de prueba/)
  })

  it('Organizador pasa cada oración a un renglón de la checklist', async () => {
    expect(await propose('Organizador', 'Comprar pan. Llamar a Ana!  ¿Pagar?\nDormir')).toBe(
      '- [ ] Comprar pan.\n- [ ] Llamar a Ana!\n- [ ] ¿Pagar?\n- [ ] Dormir'
    )
  })

  it.each(['General', 'Traductor'])('%s devuelve el texto con "(simulado)"', async (name) => {
    expect(await propose(name, 'Un texto.\nDos líneas')).toBe('Un texto.\nDos líneas (simulado)')
  })

  it('para el mismo texto siempre propone lo mismo', async () => {
    const text = 'tendrian q ver esto. Y aquello.'
    for (const name of ['Resumidor', 'Corrector', 'Ideas', 'Organizador', 'General']) {
      expect(await propose(name, text)).toBe(await propose(name, text))
    }
  })
})
