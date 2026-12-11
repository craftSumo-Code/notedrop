import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('entra al detalle de un notebook, crea un hijo y vuelve', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.locator('nav')
    const sidebarItem = (name: string): ReturnType<typeof nav.getByRole> =>
      nav.getByRole('button', { name, exact: true })
    const allNotes = nav.getByRole('button', { name: /^Todas las notas/ })
    const crumbs = nav.getByRole('navigation', { name: 'Ubicación' })
    const enter = (name: string): ReturnType<typeof nav.getByRole> =>
      nav.getByRole('button', { name: `Entrar a ${name}`, exact: true })
    const dialog = page.getByRole('dialog')
    const listTitle = page.locator('section h2')

    await expect(page.locator('section ul > li')).toHaveCount(4)
    await expect(crumbs).toHaveCount(0)

    await sidebarItem('Trabajo').hover()
    await enter('Trabajo').click()
    await expect(crumbs).toContainText('Trabajo')
    await expect(allNotes).toHaveAttribute('data-selected', 'true')
    await expect(listTitle).toHaveText('Trabajo')
    await expect(sidebarItem('Proyectos')).toHaveCount(0)
    await expect(sidebarItem('Favoritas')).toHaveCount(0)

    await page.getByTitle('Nuevo notebook en Trabajo', { exact: true }).click()
    await expect(dialog.getByRole('heading')).toHaveText('Nuevo notebook en Trabajo')
    await dialog.getByRole('textbox', { name: 'Nombre del notebook' }).fill('Clientes')
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sidebarItem('Clientes')).toBeVisible()

    await sidebarItem('Clientes').hover()
    await enter('Clientes').click()
    await expect(crumbs).toContainText('Trabajo')
    await expect(crumbs).toContainText('Clientes')
    await expect(listTitle).toHaveText('Clientes')

    await crumbs.getByRole('button', { name: 'Trabajo', exact: true }).click()
    await expect(sidebarItem('Clientes')).toBeVisible()
    await expect(listTitle).toHaveText('Trabajo')

    await crumbs.getByRole('button', { name: 'Volver a todos los notebooks' }).click()
    await expect(crumbs).toHaveCount(0)
    await expect(sidebarItem('Favoritas')).toBeVisible()
    await expect(sidebarItem('Proyectos')).toBeVisible()
    await expect(nav.getByRole('button', { name: 'Abrir Trabajo', exact: true })).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
