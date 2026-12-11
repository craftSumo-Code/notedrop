const isMac = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')

/** Formats "Mod+Shift+F" as "⌘⇧F" on macOS and "Ctrl+Shift+F" elsewhere. */
export function formatShortcut(keys: string, mac = isMac): string {
  const parts = keys.split('+')
  if (!mac) {
    return parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)).join('+')
  }
  const symbols: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃' }
  return parts.map((p) => symbols[p] ?? p).join('')
}
