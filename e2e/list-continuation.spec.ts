import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { editorText } from './editor-text'
import { appEnv } from './env'

test('Enter en una lista enumerada sigue con el próximo número y sale en un ítem vacío', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    const menu = page.getByRole('listbox', { name: 'Comandos', exact: true })

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await body.click()

    await page.keyboard.type('/numerada')
    await expect(menu).toBeVisible()
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. ')

    await page.keyboard.type('uno')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. uno\n2. ')

    await page.keyboard.type('dos')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. uno\n2. dos\n3. ')

    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. uno\n2. dos\n')

    // A task is followed by another one
    await page.keyboard.type('/tarea')
    await expect(menu).toBeVisible()
    await page.keyboard.press('Enter')
    await page.keyboard.type('pan')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. uno\n2. dos\n- [ ] pan\n- [ ] ')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('1. uno\n2. dos\n- [ ] pan\n')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
