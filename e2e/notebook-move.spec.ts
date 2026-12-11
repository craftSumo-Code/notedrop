import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('mueve un notebook desde el menú contextual, dentro de otro y de vuelta a la raíz', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.locator('nav')
    const sidebarItem = (name: string): ReturnType<typeof nav.getByRole> =>
      nav.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const move = dialog.getByRole('button', { name: 'Mover', exact: true })

    await sidebarItem('Ideas').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Mover notebook…' }).click()
    await expect(dialog.getByRole('heading')).toHaveText('Mover Ideas')
    await expect(dialog.getByRole('radio', { name: 'Raíz' })).toBeDisabled()
    await expect(dialog.getByRole('radio', { name: 'Ideas', exact: true })).toHaveCount(0)
    await expect(move).toBeDisabled()

    await dialog.getByRole('searchbox', { name: 'Buscar notebook' }).fill('trab')
    await expect(dialog.getByRole('radio')).toHaveCount(1)
    await dialog.getByText('Trabajo', { exact: true }).click()
    await move.click()
    await expect(dialog).toHaveCount(0)

    await expect(nav.getByRole('button', { name: 'Cerrar Trabajo', exact: true })).toBeVisible()
    await expect(sidebarItem('Ideas')).toBeVisible()

    // Trabajo can't go inside Ideas, its own child
    await sidebarItem('Trabajo').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Mover notebook…' }).click()
    await expect(dialog.getByRole('radio', { name: 'Ideas', exact: true })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()

    await sidebarItem('Ideas').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Mover notebook…' }).click()
    await dialog.getByText('Raíz (sin notebook padre)').click()
    await move.click()
    await expect(dialog).toHaveCount(0)
    await expect(nav.getByRole('button', { name: 'Cerrar Trabajo', exact: true })).toHaveCount(0)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
