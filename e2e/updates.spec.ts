import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { version } from '../package.json'
import type { Update } from '../src/shared/types'
import { appEnv } from './env'

async function withApp(
  run: (app: ElectronApplication, page: Page) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  try {
    const page = await app.firstWindow()
    await expect(page.locator('section ul > li').first()).toBeVisible()
    await run(app, page)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The app only looks for versions once installed: this is what it says when it finds one. */
async function announce(app: ElectronApplication, action: Update['action']): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow, ipcMain }, update) => {
      const calls = globalThis as unknown as { applied: number }
      calls.applied = 0
      ipcMain.removeHandler('updates:apply')
      ipcMain.handle('updates:apply', () => {
        calls.applied++
      })
      BrowserWindow.getAllWindows()[0].webContents.send('updates:changed', update)
    },
    { version: '9.9.9', action, url: 'https://github.com' }
  )
}

const applied = (app: ElectronApplication): Promise<number> =>
  app.evaluate(() => (globalThis as unknown as { applied: number }).applied)

test('con la versión descargada, ofrece reiniciar y guarda antes lo escrito', async () => {
  await withApp(async (app, page) => {
    const notice = page.getByRole('region', { name: 'Versión nueva' })
    await expect(notice).toHaveCount(0)

    await announce(app, 'install')
    await expect(notice).toContainText('noteDrop 9.9.9 está lista')

    await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Escrito al final')
    await notice.getByRole('button', { name: 'Reiniciar y actualizar' }).click()
    await expect.poll(() => applied(app)).toBe(1)
    const titles = await page.evaluate(async () =>
      (
        await (
          window as unknown as { api: { notes: { list: () => Promise<{ title: string }[]> } } }
        ).api.notes.list()
      ).map((note) => note.title)
    )
    expect(titles).toContain('Escrito al final')
  })
})

test('no reinicia si no se pudo guardar', async () => {
  await withApp(async (app, page) => {
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('notes:update')
      ipcMain.handle('notes:update', () => {
        throw new Error('sin espacio')
      })
    })
    await announce(app, 'install')
    await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Sin guardar')
    await page.getByRole('button', { name: 'Reiniciar y actualizar' }).click()

    await expect(page.getByRole('alert')).toContainText('No se pudieron guardar')
    expect(await applied(app)).toBe(0)
  })
})

test('si se instala a mano, ofrece la descarga y el aviso se puede ocultar', async () => {
  await withApp(async (app, page) => {
    await announce(app, 'download')
    const notice = page.getByRole('region', { name: 'Versión nueva' })
    await expect(notice).toContainText('Hay una versión nueva: 9.9.9')
    await notice.getByRole('button', { name: 'Descargar' }).click()
    await expect.poll(() => applied(app)).toBe(1)

    await notice.getByRole('button', { name: 'Ocultar el aviso' }).click()
    await expect(notice).toHaveCount(0)
  })
})

test('la configuración muestra la versión de la app', async () => {
  await withApp(async (_app, page) => {
    await page.getByRole('button', { name: 'Configuración', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText(`Versión ${version}`)
  })
})
