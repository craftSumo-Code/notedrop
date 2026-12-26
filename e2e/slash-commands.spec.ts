import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { editorText } from './editor-text'
import { appEnv } from './env'

test('el menú / inserta Markdown con teclado y con mouse', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    const menu = page.getByRole('listbox', { name: 'Comandos', exact: true })
    const options = menu.getByRole('option')

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await body.click()

    await page.keyboard.type('/')
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await page.keyboard.press('Backspace')

    await page.keyboard.type('/titulo')
    await expect(options).toHaveCount(4)
    await expect(options.first()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowDown')
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(menu).toHaveCount(0)
    await expect.poll(() => editorText(body)).toBe('## ')

    await page.keyboard.type('Hola\n/cita')
    await expect(options).toHaveCount(1)
    await options.first().click()
    await expect.poll(() => editorText(body)).toBe('## Hola\n> ')
    await expect(body).toBeFocused()

    await page.keyboard.type('ver a/b y /zzz')
    await expect(menu).toHaveCount(0)
    await expect.poll(() => editorText(body)).toBe('## Hola\n> ver a/b y /zzz')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
