import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  _electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import type { AgentRequest, Api } from '../src/shared/types'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api; innerWidth: number; innerHeight: number }

/** `factor` shortens or stretches how long the simulated agents take. */
async function withApp(
  factor: string,
  run: (page: Page, app: ElectronApplication) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      env: { ...appEnv(join(dir, 'test.db')), NOTEDROP_AGENT_DELAY_FACTOR: factor },
      colorScheme: 'dark'
    })
    const page = await app.firstWindow()
    await expect(page.locator('section ul > li').first()).toBeVisible()
    await run(page, app)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const FIRST = 'tendrian q ver esto'
const SECOND = 'Resumir este texto. Con otra oración'
const BODY = [FIRST, SECOND, 'Libre'].join('\n\n')

/** A note open in the editor with a draft on each of its first two paragraphs. */
async function addNote(page: Page): Promise<void> {
  await page.evaluate(
    async ([content, first, second]) => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Para detener', body: content })
      await window.api.requests.create(note.id, 1, first, 'Corregí la ortografía')
      await window.api.requests.create(note.id, 3, second, 'Resumí esto')
    },
    [BODY, FIRST, SECOND]
  )
  await page.reload()
  await expect(page.locator('[data-request-row]')).toHaveCount(2)
}

async function send(page: Page): Promise<void> {
  await main(page).getByRole('button', { name: 'Enviar todo' }).click()
  await expect(locks(page)).toHaveCount(2)
}

async function openWorking(page: Page): Promise<void> {
  await page
    .locator('aside')
    .getByRole('button', { name: /^Agentes/ })
    .click()
  await option(page, 'En curso').click()
  await expect(title(page)).toHaveText('En curso')
}

const main = (page: Page): Locator => page.locator('main')
const option = (page: Page, name: string): Locator =>
  page.getByRole('region', { name: 'Agentes' }).getByRole('button', {
    name: new RegExp(`^${name}`)
  })
const title = (page: Page): Locator => main(page).getByRole('heading', { level: 2 })
const stopIcon = (page: Page): Locator =>
  main(page).getByRole('button', { name: 'Detener todo', exact: true })
const tooltip = (page: Page): Locator => page.locator('[data-tooltip="Detener todo"]')
const box = (page: Page): Locator => page.getByRole('dialog')
const keep = (page: Page): Locator => box(page).getByRole('button', { name: 'Seguir', exact: true })
const confirm = (page: Page): Locator =>
  box(page).getByRole('button', { name: 'Detener', exact: true })
const bar = (page: Page): Locator => page.getByRole('status', { name: 'En curso' })
const locks = (page: Page): Locator => page.getByRole('img', { name: 'Párrafo bloqueado' })

const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())
const statuses = async (page: Page): Promise<string[]> =>
  (await requests(page)).map((r) => r.status)

/** The box hangs from the icon, lined up with its right edge and inside the window. */
async function expectAnchored(page: Page, side: 'up' | 'down'): Promise<void> {
  const icon = (await stopIcon(page).boundingBox())!
  const open = (await box(page).boundingBox())!
  const size = await page.evaluate(() => [window.innerWidth, window.innerHeight])

  expect(Math.abs(open.x + open.width - (icon.x + icon.width))).toBeLessThan(1)
  if (side === 'down') {
    expect(open.y).toBeGreaterThanOrEqual(icon.y + icon.height)
  } else {
    expect(open.y + open.height).toBeLessThanOrEqual(icon.y)
  }
  expect(open.x).toBeGreaterThanOrEqual(0)
  expect(open.y).toBeGreaterThanOrEqual(0)
  expect(open.x + open.width).toBeLessThanOrEqual(size[0])
  expect(open.y + open.height).toBeLessThanOrEqual(size[1])
}

test('en En curso: tocar afuera y Seguir no detienen; Detener lleva a Borradores', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await openWorking(page)
    await expect(stopIcon(page)).toHaveCount(0)

    // One already finished: stopping must leave it for review
    await option(page, 'Borradores').click()
    await main(page).getByRole('button', { name: 'Enviar todo' }).click()
    await expect(title(page)).toHaveText('En curso')
    await expect(stopIcon(page)).toBeVisible()
    await stopIcon(page).hover()
    await expect(tooltip(page)).toHaveCSS('opacity', '1')
    await expect(stopIcon(page)).toHaveCSS('color', 'rgb(173, 184, 184)')
    await page.mouse.move(0, 0)
    await expect(stopIcon(page)).toHaveCSS('color', 'rgb(131, 148, 149)')

    await stopIcon(page).click()
    await expect(box(page)).toHaveAccessibleName('¿Detener los 2 en curso?')
    await expect(box(page)).toHaveAccessibleDescription(
      'Vuelven a Borradores. Lo que ya terminó queda para revisar.'
    )
    await expect(stopIcon(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(tooltip(page)).toHaveCount(0)
    await expectAnchored(page, 'down')

    // Pressing inside keeps it open
    await box(page).getByText('Vuelven a Borradores').click()
    await expect(box(page)).toBeVisible()

    await main(page).getByText('No hay pedidos aquí todavía').click()
    await expect(box(page)).toHaveCount(0)
    await expect(title(page)).toHaveText('En curso')

    await stopIcon(page).click()
    await keep(page).click()
    await expect(box(page)).toHaveCount(0)

    await stopIcon(page).click()
    await stopIcon(page).click()
    await expect(box(page)).toHaveCount(0)
    expect(await statuses(page)).toEqual(['working', 'working'])

    await stopIcon(page).click()
    await confirm(page).click()
    await expect(title(page)).toHaveText('Borradores')
    await expect(box(page)).toHaveCount(0)
    await expect(stopIcon(page)).toHaveCount(0)
    await expect(main(page).getByText('2 pedidos en 1 nota')).toBeVisible()
    expect(await statuses(page)).toEqual(['draft', 'draft'])
  })
})

test('lo que ya terminó queda para revisar y N baja con el cuadro abierto', async () => {
  // The Corrector ends at 5 s and the Resumidor at 8 s
  await withApp('1', async (page) => {
    await addNote(page)
    await send(page)
    await openWorking(page)
    await stopIcon(page).click()
    await expect(box(page)).toHaveAccessibleName('¿Detener los 2 en curso?')

    await expect(box(page)).toHaveAccessibleName('¿Detener 1 en curso?', { timeout: 10_000 })
    await confirm(page).click()

    await expect(title(page)).toHaveText('Borradores')
    await expect(main(page).getByText('1 pedido en 1 nota')).toBeVisible()
    expect((await statuses(page)).sort()).toEqual(['draft', 'review'])
  })
})

test('en el editor: Detener se queda en la nota y la barra desaparece', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await expect(stopIcon(page)).toHaveCount(0)
    await send(page)
    await expect(bar(page)).toHaveText('2 agentes trabajandoPodés seguir comentando otros párrafos')

    await stopIcon(page).hover()
    await expect(tooltip(page)).toHaveCSS('opacity', '1')
    const tip = (await tooltip(page).boundingBox())!
    const icon = (await stopIcon(page).boundingBox())!
    expect(tip.y + tip.height).toBeLessThanOrEqual(icon.y)

    await stopIcon(page).click()
    await expectAnchored(page, 'up')
    await page.getByRole('textbox', { name: 'Título', exact: true }).click()
    await expect(box(page)).toHaveCount(0)
    await expect(locks(page)).toHaveCount(2)

    await stopIcon(page).click()
    await confirm(page).click()

    await expect(bar(page)).toHaveCount(0)
    await expect(box(page)).toHaveCount(0)
    await expect(locks(page)).toHaveCount(0)
    await expect(page.locator('[data-request-row]')).toHaveCount(2)
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue(
      'Para detener'
    )
    expect(await statuses(page)).toEqual(['draft', 'draft'])
  })
})

test('en la columna más angosta del editor, el cuadro queda entero', async () => {
  await withApp('100', async (page, app) => {
    await addNote(page)
    await send(page)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 700))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(1000)

    const handle = page.getByRole('separator', { name: 'Ancho del sidebar', exact: true })
    await handle.focus()
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight')
    await expect(handle).toHaveAttribute('aria-valuenow', '400')

    await stopIcon(page).click()
    await expectAnchored(page, 'up')

    const column = (await main(page).boundingBox())!
    const open = (await box(page).boundingBox())!
    expect(column.width).toBeLessThanOrEqual(300)
    expect(open.x).toBeGreaterThanOrEqual(column.x)
    expect(open.x + open.width).toBeLessThanOrEqual(column.x + column.width)

    for (const button of [keep(page), confirm(page)]) {
      const inside = (await button.boundingBox())!
      expect(inside.x).toBeGreaterThanOrEqual(open.x)
      expect(inside.x + inside.width).toBeLessThanOrEqual(open.x + open.width)
    }

    await keep(page).click()
    await expect(box(page)).toHaveCount(0)
  })
})

test('con teclado: el foco va a Seguir, Tab recorre los dos y Escape vuelve al ícono', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await send(page)
    await openWorking(page)

    await stopIcon(page).focus()
    await page.keyboard.press('Enter')
    await expect(keep(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(confirm(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(keep(page)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(confirm(page)).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(box(page)).toHaveCount(0)
    await expect(stopIcon(page)).toBeFocused()
    await expect(title(page)).toHaveText('En curso')

    // Enter on Seguir closes without stopping, and doesn't open it again
    await page.keyboard.press('Enter')
    await expect(keep(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(box(page)).toHaveCount(0)
    await expect(stopIcon(page)).toBeFocused()
    expect(await statuses(page)).toEqual(['working', 'working'])

    await page.keyboard.press('Space')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText('Borradores')
    expect(await statuses(page)).toEqual(['draft', 'draft'])
  })
})

test('si todos terminan con el cuadro abierto, se cierra solo', async () => {
  await withApp('0.4', async (page) => {
    await addNote(page)
    await send(page)
    await openWorking(page)
    await stopIcon(page).click()
    await expect(box(page)).toBeVisible()

    await expect(box(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(stopIcon(page)).toHaveCount(0)
    await expect(title(page)).toHaveText('En curso')
    await expect(main(page).getByText('No hay pedidos aquí todavía')).toBeVisible()
    expect(await statuses(page)).toEqual(['review', 'review'])
  })
})

test('si no se puede detener, el cuadro lo dice y no se cambia de vista', async () => {
  await withApp('100', async (page, app) => {
    await addNote(page)
    await send(page)
    await openWorking(page)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('requests:stopAll')
      ipcMain.handle('requests:stopAll', () => {
        throw new Error('sin base')
      })
    })

    await stopIcon(page).click()
    await confirm(page).click()

    await expect(box(page).getByRole('alert')).toHaveText('No se pudieron detener. Probá de nuevo.')
    await expect(title(page)).toHaveText('En curso')

    await keep(page).click()
    await stopIcon(page).click()
    await expect(box(page).getByRole('alert')).toHaveCount(0)
  })
})
