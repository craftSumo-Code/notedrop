import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('la app recién instalada empieza sin notas y deja crear la primera', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const env = appEnv(join(dir, 'test.db'), false)
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env })
    let page = await app.firstWindow()
    const empty = page.getByText('No hay notas. Creá una con el botón Nueva nota.')
    const nav = page.getByRole('navigation').first()

    await expect(empty).toBeVisible()
    await expect(page.locator('section ul > li')).toHaveCount(0)
    await expect(nav.getByRole('button', { name: 'Inbox', exact: true })).toBeVisible()
    await expect(nav.getByRole('button', { name: 'Trabajo', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(empty).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Mi primera nota')

    await app.close()
    app = await _electron.launch({ args: ['.'], env })
    page = await app.firstWindow()

    await expect(page.locator('section ul > li')).toHaveCount(1)
    await expect(page.getByRole('button', { name: /^Mi primera nota/ })).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
