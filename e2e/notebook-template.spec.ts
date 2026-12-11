import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('crea un notebook desde la plantilla de desarrollo de producto', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.locator('nav')
    const sidebarItem = (name: string): ReturnType<typeof nav.getByRole> =>
      nav.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const name = dialog.getByRole('textbox', { name: 'Nombre del notebook', exact: true })
    const template = dialog.getByRole('radio', { name: /Desarrollo de producto/ })

    await page.getByTitle('Nuevo notebook').click()
    await expect(template).not.toBeChecked()
    await template.check()
    await expect(dialog.getByRole('radio', { name: /Notebook vacío/ })).not.toBeChecked()
    await name.fill('AIBR')
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(dialog).toHaveCount(0)

    await expect(sidebarItem('AIBR')).toBeVisible()
    await nav.getByRole('button', { name: 'Abrir AIBR', exact: true }).click()
    for (const child of ['Features', 'Bugs', 'Release Notes', 'Decisions']) {
      await expect(sidebarItem(child)).toBeVisible()
    }
    for (const tag of ['Web', 'Server', 'Important']) {
      await expect(nav.getByRole('button', { name: tag, exact: true })).toBeVisible()
    }

    // The same template works for a second product: names are unique per parent
    await page.getByTitle('Nuevo notebook').click()
    await template.check()
    await name.fill('Slik')
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sidebarItem('Slik')).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
