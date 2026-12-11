import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('los botones muestran tooltip con atajo y ⌘N crea una nota', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const newNote = page.getByRole('button', { name: 'Nueva nota', exact: true })
    const tip = page.locator('[data-tooltip="Nueva nota"]')

    await expect(page.locator('section ul > li')).toHaveCount(4)
    await expect(tip).toHaveCSS('opacity', '0')

    await newNote.hover()
    await expect(tip).toHaveCSS('opacity', '1')
    await expect(tip.locator('kbd')).toHaveText(/^(⌘N|Ctrl\+N)$/)

    await page.mouse.move(0, 400)
    await expect(tip).toHaveCSS('opacity', '0')

    await page.keyboard.press('ControlOrMeta+n')
    await expect(page.locator('section ul > li')).toHaveCount(5)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
