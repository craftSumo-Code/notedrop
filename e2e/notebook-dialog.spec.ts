import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('crea notebooks desde el diálogo, en la raíz y como hijo', async () => {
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
    const create = dialog.getByRole('button', { name: 'Crear', exact: true })

    await page.getByTitle('Nuevo notebook').click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading')).toHaveText('Nuevo notebook')
    await expect(name).toBeFocused()
    await expect(dialog.getByRole('radio', { name: /Notebook vacío/ })).toBeChecked()
    await expect(create).toBeDisabled()

    await name.fill('Recetas')
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sidebarItem('Recetas')).toHaveCount(0)

    await page.getByTitle('Nuevo notebook').click()
    await name.fill('Trabajo')
    await create.click()
    await expect(dialog.getByRole('alert')).toHaveText('No se pudo crear el notebook.')
    await expect(dialog).toBeVisible()

    await name.fill('Recetas')
    await create.click()
    await expect(dialog).toHaveCount(0)
    await expect(sidebarItem('Recetas')).toBeVisible()

    await sidebarItem('Trabajo').hover()
    await nav.getByRole('button', { name: 'Entrar a Trabajo', exact: true }).click()
    await nav.getByTitle('Nuevo notebook en Trabajo', { exact: true }).click()
    await expect(dialog.getByRole('heading')).toHaveText('Nuevo notebook en Trabajo')
    await name.fill('Clientes')
    await name.press('Enter')
    await expect(dialog).toHaveCount(0)
    await expect(sidebarItem('Clientes')).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
