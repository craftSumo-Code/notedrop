/// <reference types="node" />
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, 'theme.css'), 'utf8')

function tokens(block: string): Record<string, string> {
  const matches = block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/gi)
  return Object.fromEntries(Array.from(matches, ([, name, hex]) => [name, hex]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const [darkBlock, lightBlock = ''] = css.split('@media (prefers-color-scheme: light)')
const dark = tokens(darkBlock)
const light = tokens(lightBlock)

const accents = [
  'accent-300',
  'accent-400',
  'accent-500',
  'accent-600',
  'red',
  'yellow',
  'green',
  'cyan',
  'orange'
]
const rows = ['row-hover', 'row-selected', 'row-active']

function expectReadable(
  theme: Record<string, string>,
  text: string[],
  backgrounds: string[]
): void {
  for (const name of text) {
    for (const background of backgrounds) {
      expect(
        contrast(theme[name], theme[background]),
        `${name} sobre ${background}`
      ).toBeGreaterThanOrEqual(4.5)
    }
  }
}

describe('contraste del tema', () => {
  it('el claro redefine todos los colores del oscuro', () => {
    expect(Object.keys(dark).length).toBeGreaterThan(0)
    expect(Object.keys(light).sort()).toEqual(Object.keys(dark).sort())
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el texto llega a 4,5:1 sobre fondo y superficies', (_, theme) => {
    expectReadable(theme, ['fg', 'muted'], ['bg', 'surface'])
  })

  it('en claro los acentos se leen sobre fondo y superficies', () => {
    expectReadable(light, accents, ['bg', 'surface'])
  })

  it('en claro el texto se lee también sobre las filas resaltadas', () => {
    expectReadable(light, ['fg', 'muted', 'row-selected-fg'], rows)
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el violeta de los agentes se lee', (_, theme) => {
    expectReadable(theme, ['agent-300'], ['bg', 'surface', 'agent-900'])
    expectReadable(theme, ['agent-700-fg'], ['agent-700'])
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el párrafo resaltado y la caja del pedido se leen', (_, theme) => {
    expectReadable(theme, ['strong'], ['bg', 'surface', 'accent-900'])
    // Text of a completed task inside it
    expectReadable(theme, ['fg'], ['accent-900'])
    expectReadable(theme, ['agent-500-fg'], ['agent-500'])
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s la marca del borrador y la barra se leen', (_, theme) => {
    expectReadable(theme, ['strong'], ['surface', 'agent-900'])
    expectReadable(theme, ['agent-700-fg'], ['agent-700'])
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el texto de lo listo para revisar se lee', (_, theme) => {
    expectReadable(theme, ['ready'], ['bg'])
    expectReadable(theme, ['strong'], ['proposal-old', 'proposal-new'])
    expectReadable(theme, ['ready'], ['proposal-new'])
    expectReadable(theme, ['danger-fg'], ['proposal-old', 'bg'])
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s la línea que une los pedidos se distingue del fondo', (_, theme) => {
    expect(contrast(theme['guide'], theme['bg'])).toBeGreaterThanOrEqual(2)
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el botón que detiene y su error se leen', (_, theme) => {
    expectReadable(theme, ['danger-fg'], ['danger-bg', 'surface'])
  })

  it.each([
    ['oscuro', dark],
    ['claro', light]
  ])('en %s el texto blanco del botón primario llega a 4,5:1', (_, theme) => {
    expectReadable({ ...theme, white: '#ffffff' }, ['white'], ['btn', 'btn-hover', 'btn-active'])
  })
})
