import { describe, expect, it } from 'vitest'
import { applyProposal, blockAt, splitBlocks } from './blocks'

const summary = (text: string): [number, string][] =>
  splitBlocks(text).map((block) => [block.line, block.text])

describe('splitBlocks', () => {
  it('separa por líneas en blanco y numera desde 1', () => {
    expect(splitBlocks('uno\ndos\n\n\ntres')).toEqual([
      { line: 1, text: 'uno\ndos', lines: ['uno', 'dos'] },
      { line: 5, text: 'tres', lines: ['tres'] }
    ])
  })

  it('cuenta como en blanco una línea con solo espacios o tabulaciones', () => {
    expect(summary('uno\n   \ndos\n\t\ntres')).toEqual([
      [1, 'uno'],
      [3, 'dos'],
      [5, 'tres']
    ])
  })

  it.each(['```', '~~~'])('un bloque entre %s es uno solo aunque tenga líneas en blanco', (f) => {
    const code = `${f}js\nconst a = 1\n\n\nconst b = 2\n${f}`
    expect(summary(`antes\n\n${code}\n\ndespués`)).toEqual([
      [1, 'antes'],
      [3, code],
      [10, 'después']
    ])
  })

  it('no cierra la cerca con la otra marca ni con una más corta', () => {
    const code = '````\n```\n\n~~~~\n\n````'
    expect(summary(`${code}\n\nfin`)).toEqual([
      [1, code],
      [8, 'fin']
    ])
  })

  it('una cerca sin cerrar llega hasta el final del documento', () => {
    expect(summary('uno\n\n```\ndos\n\ntres\n')).toEqual([
      [1, 'uno'],
      [3, '```\ndos\n\ntres\n']
    ])
  })

  it('tres comillas que abren y cierran en la misma línea no son una cerca', () => {
    expect(summary('```a``` suelto\n\ndos')).toEqual([
      [1, '```a``` suelto'],
      [3, 'dos']
    ])
  })

  it('un título o una lista pegados al texto forman un solo párrafo', () => {
    expect(summary('## Título\ntexto\n- uno\n- dos')).toEqual([
      [1, '## Título\ntexto\n- uno\n- dos']
    ])
  })

  it('toma la última línea con o sin salto final', () => {
    expect(summary('uno\n\ndos')).toEqual([
      [1, 'uno'],
      [3, 'dos']
    ])
    expect(summary('uno\n\ndos\n')).toEqual([
      [1, 'uno'],
      [3, 'dos']
    ])
  })

  it('una nota vacía o en blanco no tiene párrafos', () => {
    expect(splitBlocks('')).toEqual([])
    expect(splitBlocks('\n  \n')).toEqual([])
  })
})

describe('blockAt', () => {
  const blocks = splitBlocks('a\nb\nc\n\n```\n\nx\n```')

  it('encuentra el párrafo desde cualquiera de sus líneas', () => {
    expect([1, 2, 3].map((line) => blockAt(blocks, line)?.text)).toEqual(Array(3).fill('a\nb\nc'))
    expect([5, 6, 7, 8].map((line) => blockAt(blocks, line)?.line)).toEqual([5, 5, 5, 5])
  })

  it('no devuelve nada en una línea en blanco ni fuera del texto', () => {
    expect(blockAt(blocks, 4)).toBeUndefined()
    expect(blockAt(blocks, 9)).toBeUndefined()
    expect(blockAt([], 1)).toBeUndefined()
  })
})

describe('applyProposal', () => {
  it('cambia el párrafo y dice cuántas líneas creció', () => {
    expect(
      applyProposal('Uno\n\nDos\nsigue\n\nTres\n', {
        line: 3,
        original: 'Dos\nsigue',
        result: 'Dos\n\n- a\n- b'
      })
    ).toEqual({ text: 'Uno\n\nDos\n\n- a\n- b\n\nTres\n', line: 3, growth: 2 })
  })

  it('entre párrafos iguales, el más cercano a la línea guardada', () => {
    const text = 'Igual\n\nIgual\n\nIgual'
    expect(applyProposal(text, { line: 4, original: 'Igual', result: 'X' })?.text).toBe(
      'Igual\n\nX\n\nIgual'
    )
    expect(applyProposal(text, { line: 9, original: 'Igual', result: 'X' })?.line).toBe(5)
  })

  it('no toca nada si el párrafo ya no dice lo que se envió', () => {
    expect(applyProposal('Otra cosa', { line: 1, original: 'Uno', result: 'X' })).toBeNull()
  })
})
