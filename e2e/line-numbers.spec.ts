import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { editorText, selectLine, TEXT_START } from './editor-text'
import { appEnv } from './env'

const TEXT = `# Plan\n\n${'palabra '.repeat(60).trim()}\n\nTercer párrafo\n\nÚltima línea`

/** How far each visible number is from the first row of text of its line. */
function misplaced(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const numbers = [...document.querySelectorAll('.cm-lineNumbers .cm-gutterElement > div')]
      .filter((el) => getComputedStyle(el).visibility !== 'hidden')
      .map((el) => el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).paddingTop))
    const lines = [...document.querySelectorAll('.cm-line')].map(
      (el) => el.getBoundingClientRect().top + parseFloat(getComputedStyle(el).paddingTop)
    )
    if (numbers.length !== lines.length) return [Infinity]
    return numbers.map((top, i) => Math.abs(top - lines[i])).filter((distance) => distance > 1)
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`numera las líneas en ${theme === 'light' ? 'claro' : 'oscuro'}, también con pedidos`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    let app: ElectronApplication | undefined

    try {
      app = await _electron.launch({
        args: ['.'],
        env: appEnv(join(dir, 'test.db')),
        colorScheme: theme
      })
      const page = await app.firstWindow()
      const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
      const numbers = page.locator('.cm-lineNumbers .cm-gutterElement:visible')

      await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
      // The sample note on screen before this one also has a single line
      await expect.poll(() => editorText(body)).toBe('')
      await expect(numbers).toHaveText(['1'])
      await body.fill(TEXT)
      await expect(numbers).toHaveText(['1', '2', '3', '4', '5', '6', '7'])
      await expect.poll(() => misplaced(page)).toEqual([])

      await expect(page.locator('.cm-activeLineGutter')).toHaveText('7')
      await body.press(TEXT_START)
      await expect(page.locator('.cm-activeLineGutter')).toHaveText('1')

      // A draft adds padding to its paragraph and a row under it
      await selectLine(page.locator('.cm-line').filter({ hasText: 'Tercer' }))
      const plus = page.getByRole('button', { name: 'Pedir algo sobre este párrafo' })
      await plus.click()
      await expect(page.locator('[data-request-box]')).toBeVisible()
      await expect.poll(() => misplaced(page)).toEqual([])
      await page.keyboard.type('Resumí')
      await page.keyboard.press('Enter')
      await expect(page.locator('[data-request-row]')).toBeVisible()
      await expect.poll(() => misplaced(page)).toEqual([])

      await page.getByRole('button', { name: 'Dividido', exact: true }).click()
      await expect.poll(() => misplaced(page)).toEqual([])

      // The column grows with the note
      await page.getByRole('button', { name: 'Editor', exact: true }).click()
      // Selected by the editor first: if it redraws in the middle of fill(), which only selects in the
      // page, it goes back to its own selection and the rest of the text would stay
      await body.press('ControlOrMeta+a')
      await body.fill(Array.from({ length: 1200 }, (_, i) => `línea ${i + 1}`).join('\n'))
      await expect(numbers.last()).toHaveText('1200')
      await expect.poll(() => misplaced(page)).toEqual([])
    } finally {
      await app?.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
}
