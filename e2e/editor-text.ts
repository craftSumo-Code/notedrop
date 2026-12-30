import type { Locator } from '@playwright/test'

/** The text of the note, without the hint shown while it is empty. */
export async function editorText(editor: Locator): Promise<string> {
  const lines = await editor.locator('.cm-line').evaluateAll((elements) =>
    elements.map((element) => {
      const line = element.cloneNode(true) as Element
      line.querySelector('.cm-placeholder')?.remove()
      return line.textContent
    })
  )
  return lines.join('\n')
}

/** Keys that take the caret to the start and to the end of the whole text. */
const isMac = process.platform === 'darwin'
export const TEXT_START = isMac ? 'Meta+ArrowUp' : 'Control+Home'
export const TEXT_END = isMac ? 'Meta+ArrowDown' : 'Control+End'

/** Selects a whole line of the note, as a triple click does. */
export function selectLine(line: Locator): Promise<void> {
  return line.click({ clickCount: 3 })
}
