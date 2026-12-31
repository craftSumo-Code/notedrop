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

    // Each one comes with an example of how to write its notes
    await sidebarItem('Bugs').click()
    await expect(page.locator('section ul > li')).toHaveCount(1)
    await expect(page.locator('section ul > li')).toContainText('Ejemplo: ')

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

test('la plantilla reabre Etiquetas solo si agrega etiquetas nuevas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.locator('nav')
    const button = (name: string): ReturnType<typeof nav.getByRole> =>
      nav.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const createNotebook = async (name: string, fromTemplate: boolean): Promise<void> => {
      await page.getByTitle('Nuevo notebook').click()
      if (fromTemplate) {
        await dialog.getByRole('radio', { name: /Desarrollo de producto/ }).check()
      }
      await dialog.getByRole('textbox', { name: 'Nombre del notebook', exact: true }).fill(name)
      await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect(button(name)).toBeVisible()
    }

    // Given colapsada, When el notebook se crea sin plantilla, Then sigue colapsada
    await button('Ocultar Etiquetas').click()
    await createNotebook('Vacío', false)
    await expect(button('Mostrar Etiquetas')).toHaveAttribute('aria-expanded', 'false')

    // When la plantilla agrega etiquetas nuevas, Then se abre y las muestra
    await createNotebook('AIBR', true)
    await expect(button('Ocultar Etiquetas')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Web')).toBeVisible()

    // When todas las etiquetas de la plantilla ya existen, Then sigue colapsada
    await button('Ocultar Etiquetas').click()
    await createNotebook('Slik', true)
    await expect(button('Mostrar Etiquetas')).toHaveAttribute('aria-expanded', 'false')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
