import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { editorText } from './editor-text'
import { appEnv } from './env'

test('el menú ⋮ duplica, copia y mueve a la papelera', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const items = page.locator('section ul > li')
    const title = page.getByRole('textbox', { name: 'Título', exact: true })
    const more = page.getByRole('button', { name: 'Más acciones', exact: true })
    const menu = page.getByRole('menu', { name: 'Más acciones', exact: true })
    const entry = (name: string): ReturnType<typeof page.getByRole> =>
      menu.getByRole('menuitem', { name, exact: true })

    await expect(items).toHaveCount(4)
    const original = await title.inputValue()

    await more.click()
    await expect(menu).toBeVisible()
    await expect(entry('Mover a notebook…')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(entry('Duplicar')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)

    await more.click()
    await entry('Duplicar').click()
    await expect(items).toHaveCount(5)
    await expect(title).toHaveValue(`${original} (copia)`)

    await more.click()
    await entry('Copiar como Markdown').click()
    const body = await editorText(
      page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    )
    const electronApp = app
    await expect
      .poll(() => electronApp.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe(body)

    await more.click()
    await title.click()
    await expect(menu).toHaveCount(0)

    await more.click()
    await entry('Mover a la papelera').click()
    await expect(items).toHaveCount(4)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
