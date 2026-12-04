import { describe, expect, it } from 'vitest'
import { formatDate } from './formatDate'

const NOW = 1_800_000_000_000
const MINUTE = 60_000
const HOUR = 60 * MINUTE

describe('formatDate', () => {
  it('muestra la fecha relativa', () => {
    expect(formatDate(NOW - 5 * MINUTE, NOW)).toBe('hace 5 min')
    expect(formatDate(NOW - 2 * HOUR, NOW)).toBe('hace 2 h')
    expect(formatDate(NOW - 24 * HOUR, NOW)).toBe('ayer')
  })
})
