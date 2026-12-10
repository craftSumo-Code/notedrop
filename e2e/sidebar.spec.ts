import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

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
