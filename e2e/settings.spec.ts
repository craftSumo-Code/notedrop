import { mkdtempSync, rmSync } from 'fs'
import { tmpdir, userInfo } from 'os'
import { join } from 'path'
import {
  _electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import { appEnv } from './env'

const backgrounds = { light: 'rgb(253, 246, 227)', dark: 'rgb(0, 20, 26)' }

type Session = {
  app: () => ElectronApplication
  page: () => Page
  reopen: () => Promise<void>
}

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  let page: Page

  const launch = async (): Promise<void> => {
    // Without emulation, so the page follows the theme of the app
    app = await _electron.launch({
      args: ['.'],
      env: appEnv(join(dir, 'test.db')),
      colorScheme: null
    })
    page = await app.firstWindow()
  }

  try {
    await launch()
    await run({
      app: () => app!,
      page: () => page,
      reopen: async () => {
        await app?.close()
        await launch()
      }
    })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Configuración', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Configuración' })
  await expect(dialog).toBeVisible()
  return dialog
}

function themeSource(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)
}

test('el pie del sidebar muestra el usuario y abre la configuración', async () => {
  await withApp(async ({ page }) => {
    const footer = page().locator('aside footer')
    await expect(footer.getByText(userInfo().username, { exact: true })).toBeVisible()

    const dialog = await openSettings(page())
    await expect(dialog.getByRole('button', { name: 'Tema' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    await page().keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    await openSettings(page())
    await dialog.getByRole('button', { name: 'Cerrar la configuración' }).click()
    await expect(dialog).toHaveCount(0)

    await openSettings(page())
    await page().mouse.click(5, 300)
    await expect(dialog).toHaveCount(0)
  })
})

test('el tema elegido se aplica en el momento y se recuerda', async () => {
  await withApp(async ({ app, page, reopen }) => {
    let dialog = await openSettings(page())
    await expect(dialog.getByRole('radio', { name: 'Automático' })).toBeChecked()

    await dialog.getByRole('radio', { name: 'Claro' }).check()
    await expect(page().locator('body')).toHaveCSS('background-color', backgrounds.light)
    await dialog.getByRole('radio', { name: 'Oscuro' }).check()
    await expect(page().locator('body')).toHaveCSS('background-color', backgrounds.dark)
    await dialog.getByRole('radio', { name: 'Claro' }).check()
    await expect(page().locator('body')).toHaveCSS('background-color', backgrounds.light)

    await reopen()
    await expect(page().locator('body')).toHaveCSS('background-color', backgrounds.light)
    expect(await themeSource(app())).toBe('light')

    dialog = await openSettings(page())
    await expect(dialog.getByRole('radio', { name: 'Claro' })).toBeChecked()
    await dialog.getByRole('radio', { name: 'Automático' }).check()
    await expect.poll(() => themeSource(app())).toBe('system')
  })
})

test('sin clave, la sección de la API dice que las respuestas son simuladas', async () => {
  await withApp(async ({ page }) => {
    const dialog = await openSettings(page())
    await dialog.getByRole('button', { name: 'API de Claude' }).click()

    await expect(dialog.getByRole('status')).toContainText('responden con textos simulados')
    await expect(dialog.getByRole('button', { name: 'Comprobar y guardar' })).toBeDisabled()
    for (const name of ['Resumidor', 'Corrector', 'Ideas', 'Organizador', 'Redactor', 'General']) {
      const model = dialog.getByLabel(`Modelo de ${name}`, { exact: true })
      await expect(model).toBeDisabled()
      await expect(model).toHaveValue('claude-opus-5-6')
    }
  })
})
