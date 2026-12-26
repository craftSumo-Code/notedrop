import type { Locator } from '@playwright/test'

export async function editorText(editor: Locator): Promise<string> {
  const lines = await editor.locator('.cm-line').allTextContents()
  return lines.join('\n')
}

/** Keys that take the caret to the start and to the end of the whole text. */
const isMac = process.platform === 'darwin'
export const TEXT_START = isMac ? 'Meta+ArrowUp' : 'Control+Home'
export const TEXT_END = isMac ? 'Meta+ArrowDown' : 'Control+End'
