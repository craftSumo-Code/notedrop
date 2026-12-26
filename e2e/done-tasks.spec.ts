import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import type { Api } from '../src/shared/types'
import { editorText, TEXT_START } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

const BODY = '- [x] uno\n- [X] dos\n- [ ] tres\n\n```\n- [x] en código\n```'
const colors = { light: 'rgb(85, 105, 112)', dark: 'rgb(131, 148, 149)' }

for (const theme of ['light', 'dark'] as const) {
  test(`tacha y atenúa las completadas en ${theme === 'light' ? 'claro' : 'oscuro'}`, async () => {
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
      const done = body.locator('.cm-done-task')
      const saved = (text: string): Promise<boolean> =>
        page.evaluate(
          async (value) => (await window.api.notes.list()).some((note) => note.body === value),
          text
        )

      const items = page.locator('section ul > li')
      await expect(items).toHaveCount(4)
      await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
      await expect(items).toHaveCount(5)
      await body.fill(BODY)
      await expect(done).toHaveText(['uno', 'dos'])
      for (const task of await done.all()) {
        await expect(task).toHaveCSS('text-decoration-line', 'line-through')
        await expect(task).toHaveCSS('color', colors[theme])
      }
      expect(await editorText(body)).toBe(BODY)
      await expect.poll(() => saved(BODY)).toBe(true)

      // Unchecking the first one by hand, and checking it again
      await body.press(TEXT_START)
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Backspace')
      await page.keyboard.type(' ')
      await expect(done).toHaveText(['dos'])
      await expect.poll(() => saved(BODY.replace('[x] uno', '[ ] uno'))).toBe(true)
      await page.keyboard.press('Backspace')
      await page.keyboard.type('x')
      await expect(done).toHaveText(['uno', 'dos'])
      await expect.poll(() => saved(BODY)).toBe(true)
    } finally {
      await app?.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
}
