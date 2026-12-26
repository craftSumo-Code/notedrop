import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Locator } from '@playwright/test'
import { appEnv } from './env'

test('cambia el estado de una nota, cuenta y filtra por estado', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const nav = page.getByRole('navigation').first()
    const sidebarItem = (name: string): Locator => nav.getByRole('button', { name, exact: true })
    const items = page.locator('section ul > li')
    const statusButton = page.getByRole('button', { name: /^Estado: / })
    const pick = (name: string): Locator => page.getByRole('menuitem', { name, exact: true })

    await expect(items).toHaveCount(4)
    await expect(sidebarItem('Activa')).toContainText('0')
    await expect(statusButton).toHaveAccessibleName('Estado: Sin estado')

    await statusButton.click()
    await pick('Activa').click()
    await expect(statusButton).toHaveAccessibleName('Estado: Activa')
    await expect(sidebarItem('Activa')).toContainText('1')

    await sidebarItem('Activa').click()
    await expect(items).toHaveCount(1)
    await expect(page.locator('section h2')).toHaveText('Activa')

    await statusButton.click()
    await pick('Completada').click()
    await expect(sidebarItem('Activa')).toContainText('0')
    await expect(sidebarItem('Completada')).toContainText('1')

    await page.getByRole('button', { name: 'Ocultar Estado', exact: true }).click()
    await expect(sidebarItem('Completada')).toHaveCount(0)
    await page.getByRole('button', { name: 'Mostrar Estado', exact: true }).click()
    await expect(sidebarItem('Completada')).toBeVisible()

    await app.close()
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const reopened = await app.firstWindow()
    await expect(
      reopened
        .getByRole('navigation')
        .first()
        .getByRole('button', { name: 'Completada', exact: true })
    ).toContainText('1')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('una nota creada desde un estado nace con ese estado y aparece en su lista', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.getByRole('navigation').first()
    const sidebarItem = (name: string): Locator => nav.getByRole('button', { name, exact: true })
    const items = page.locator('section ul > li')
    const newNote = page.getByRole('button', { name: 'Nueva nota', exact: true })
    const statusButton = page.getByRole('button', { name: /^Estado: / })

    for (const status of ['Activa', 'En espera', 'Completada', 'Descartada']) {
      await sidebarItem(status).click()
      await expect(items).toHaveCount(0)
      await newNote.click()
      await expect(items).toHaveCount(1)
      await expect(statusButton).toHaveAccessibleName(`Estado: ${status}`)
      await expect(sidebarItem(status)).toContainText('1')
    }

    await sidebarItem('Todas las notas').click()
    await newNote.click()
    await expect(items).toHaveCount(9)
    await expect(statusButton).toHaveAccessibleName('Estado: Sin estado')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
