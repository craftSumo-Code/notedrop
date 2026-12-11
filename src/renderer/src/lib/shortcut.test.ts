import { describe, expect, it } from 'vitest'
import { formatShortcut } from './shortcut'

describe('formatShortcut', () => {
  it('usa símbolos en macOS', () => {
    expect(formatShortcut('Mod+/', true)).toBe('⌘/')
    expect(formatShortcut('Mod+Shift+F', true)).toBe('⌘⇧F')
  })

  it('usa Ctrl en Windows y Linux', () => {
    expect(formatShortcut('Mod+N', false)).toBe('Ctrl+N')
    expect(formatShortcut('Mod+Shift+F', false)).toBe('Ctrl+Shift+F')
  })
})
