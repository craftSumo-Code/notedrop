import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { appEnv } from './env'

type Theme = 'light' | 'dark'

const colors = {
  light: {
    bg: 'rgb(253, 246, 227)',
    surface: 'rgb(238, 232, 213)',
    fg: 'rgb(81, 101, 108)',
    window: '#FDF6E3'
  },
  dark: {
    bg: 'rgb(0, 20, 26)',
    surface: 'rgb(0, 27, 34)',
    fg: 'rgb(173, 184, 184)',
    window: '#00141A'
  }
}

type Session = { app: ElectronApplication; page: Page }

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    // Without emulation, so the page follows the theme of the system as the app does
    app = await _electron.launch({
      args: ['.'],
      env: appEnv(join(dir, 'test.db')),
      colorScheme: null
    })
    await run({ app, page: await app.firstWindow() })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

async function setSystemTheme(app: ElectronApplication, theme: Theme): Promise<void> {
  await app.evaluate(({ nativeTheme }, value) => {
    nativeTheme.themeSource = value
  }, theme)
}

/** Replaces the window, so the new one opens with the current theme of the system. */
async function reopenWindow(app: ElectronApplication): Promise<Page> {
  const opened = app.waitForEvent('window')
  await app.evaluate(({ app, BrowserWindow }) => {
    app.removeAllListeners('window-all-closed')
    BrowserWindow.getAllWindows()[0].destroy()
    app.emit('activate')
  })
  return opened
}

async function expectTheme(app: ElectronApplication, page: Page, theme: Theme): Promise<void> {
  const expected = colors[theme]
  await expect(page.locator('body')).toHaveCSS('background-color', expected.bg)
  await expect(page.locator('body')).toHaveCSS('color', expected.fg)
  await expect(page.locator('aside')).toHaveCSS('background-color', expected.surface)
  await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor())
    )
    .toBe(expected.window)
}

for (const theme of ['light', 'dark'] as const) {
  test(`abre en ${theme === 'light' ? 'claro' : 'oscuro'} si el sistema está así`, async () => {
    await withApp(async ({ app }) => {
      await setSystemTheme(app, theme)
      const page = await reopenWindow(app)
      await expectTheme(app, page, theme)
    })
  })
}

test('cambia de tema con la app abierta, sin recargar', async () => {
  await withApp(async ({ app, page }) => {
    await setSystemTheme(app, 'dark')
    await expectTheme(app, page, 'dark')
    await page.evaluate(() => document.body.setAttribute('data-same-page', 'true'))

    await setSystemTheme(app, 'light')
    await expectTheme(app, page, 'light')
    await setSystemTheme(app, 'dark')
    await expectTheme(app, page, 'dark')

    await expect(page.locator('body')).toHaveAttribute('data-same-page', 'true')
  })
})
