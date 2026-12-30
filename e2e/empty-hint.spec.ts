import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { editorText } from './editor-text'
import { appEnv } from './env'

test('la nota vacía avisa que / muestra los comandos', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    const menu = page.getByRole('listbox', { name: 'Comandos', exact: true })
    const hint = page.getByText('Escribí / para ver los comandos', { exact: true })

    // Una nota con texto no lo muestra
    await expect(body).toBeVisible()
    await expect(hint).toHaveCount(0)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await expect(hint).toBeVisible()
    await expect.poll(() => editorText(body)).toBe('')

    // Se puede hacer clic encima, y sigue ahí hasta que se escribe
    const box = (await hint.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(body).toBeFocused()
    await expect(hint).toBeVisible()

    await page.keyboard.type('/')
    await expect(hint).toHaveCount(0)
    await expect(menu).toBeVisible()
    await expect.poll(() => editorText(body)).toBe('/')

    await page.keyboard.press('Escape')
    await page.keyboard.press('Backspace')
    await expect(hint).toBeVisible()

    await page.keyboard.type('Hola')
    await expect(hint).toHaveCount(0)
    await expect.poll(() => editorText(body)).toBe('Hola')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
