import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  _electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import { appEnv } from './env'

async function launch(dbPath: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
  return { app, page: await app.firstWindow() }
}

test('el sidebar se oculta y se muestra con el botón y con el atajo', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const sidebar = page.locator('aside')
    const toggle = page.getByRole('button', { name: 'Alternar sidebar', exact: true })

    await expect(sidebar).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')

    await toggle.click()
    await expect(sidebar).toHaveCount(0)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await page.keyboard.press('ControlOrMeta+/')
    await expect(sidebar).toBeVisible()

    await page.keyboard.press('ControlOrMeta+/')
    await expect(sidebar).toHaveCount(0)

    await toggle.click()
    await expect(sidebar).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('el sidebar se reabre como quedó y expandir el editor no lo cambia', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    let page: Page
    ;({ app, page } = await launch(dbPath))
    const sidebar = (): Locator => page.locator('aside')
    const toggle = (): Locator =>
      page.getByRole('button', { name: 'Alternar sidebar', exact: true })
    const reopen = async (): Promise<void> => {
      await app?.close()
      ;({ app, page } = await launch(dbPath))
      await expect(toggle()).toBeVisible()
    }

    await toggle().click()
    await expect(sidebar()).toHaveCount(0)
    await reopen()
    await expect(sidebar()).toHaveCount(0)
    await expect(toggle()).toHaveAttribute('aria-pressed', 'false')

    await page.keyboard.press('ControlOrMeta+/')
    await expect(sidebar()).toBeVisible()
    await reopen()
    await expect(sidebar()).toBeVisible()

    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(sidebar()).toHaveCount(0)
    await reopen()
    await expect(sidebar()).toBeVisible()

    await page.evaluate(() => localStorage.setItem('sidebarVisible', 'cualquiera'))
    await reopen()
    await expect(sidebar()).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('oculto sobrevive a expandir el editor, y si no se puede leer aparece visible', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    // given: el sidebar quedó oculto
    let page: Page
    ;({ app, page } = await launch(dbPath))
    const toggle = (): Locator =>
      page.getByRole('button', { name: 'Alternar sidebar', exact: true })
    await toggle().click()
    await expect(page.locator('aside')).toHaveCount(0)

    // when: se expande el editor, se vuelve y se reabre la app
    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(toggle()).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(toggle()).toBeVisible()
    await app.close()
    ;({ app, page } = await launch(dbPath))

    // then: sigue oculto
    await expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('aside')).toHaveCount(0)

    // when: leer lo guardado lanza un error
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new DOMException('ilegible', 'SecurityError')
      }
    })
    await page.reload()

    // then: aparece visible y el botón sigue funcionando
    await expect(page.locator('aside')).toBeVisible()
    await toggle().click()
    await expect(page.locator('aside')).toHaveCount(0)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
