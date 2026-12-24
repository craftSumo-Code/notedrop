import type { Locator } from '@playwright/test'

export async function editorText(editor: Locator): Promise<string> {
  const lines = await editor.locator('.cm-line').allTextContents()
  return lines.join('\n')
}
