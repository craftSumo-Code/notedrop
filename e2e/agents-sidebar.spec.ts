import { spawnSync } from 'child_process'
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
import electronPath from 'electron'
import type { Api, RequestStatus } from '../src/shared/types'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

type Session = {
  page: () => Page
  /**
   * Reopens the app and sets the status of the seeded requests. It is set with the app open because
   * on opening, what was left working goes back to draft; then the screen is reloaded.
   */
  reopenWith: (statuses: RequestStatus[]) => Promise<void>
}

const statusScript = `
  const db = new (require('better-sqlite3'))(process.argv[1])
  const ids = db.prepare('SELECT id FROM requests ORDER BY created_at, rowid').all()
  const update = db.prepare('UPDATE requests SET status = ? WHERE id = ?')
  JSON.parse(process.argv[2]).forEach((status, i) => update.run(status, ids[i].id))
  db.close()
`

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined
  let page: Page
  const loaded = (): Promise<void> => expect(page.locator('section ul > li').first()).toBeVisible()
  const launch = async (): Promise<void> => {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    await loaded()
  }

  try {
    await launch()
    await run({
      page: () => page,
      reopenWith: async (statuses) => {
        await app?.close()
        app = undefined
        await launch()
        const result = spawnSync(
          electronPath as unknown as string,
          ['-e', statusScript, dbPath, JSON.stringify(statuses)],
          { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' }
        )
        expect(result.status, result.stderr).toBe(0)
        await page.reload()
        await loaded()
      }
    })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

/** One draft request on each of the first notes of the list. */
async function seedRequests(page: Page, total: number): Promise<void> {
  await page.evaluate(async (amount) => {
    const notes = await window.api.notes.list()
    for (let i = 0; i < amount; i++) {
      const note = notes[i % notes.length]
      await window.api.requests.create(note.id, 1, note.body, 'Resumí esto')
    }
  }, total)
}

const robotButton = (page: Page): Locator =>
  page.locator('aside').getByRole('button', { name: /^Agentes/ })
const agentsSidebar = (page: Page): Locator => page.getByRole('region', { name: 'Agentes' })
const option = (page: Page, name: string): Locator =>
  agentsSidebar(page).getByRole('button', { name: new RegExp(`^${name}`) })
const count = (page: Page, view: string): Locator =>
  agentsSidebar(page).locator(`[data-count="${view}"]`)
const panelTitle = (page: Page): Locator => page.locator('main').getByRole('heading', { level: 2 })
const listTitle = (page: Page): Locator => page.locator('section h2')
const noteTitle = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Título', exact: true })
const sidebarItem = (page: Page, name: string): Locator =>
  page.locator('aside').getByRole('button', { name, exact: true })

test('el robot abre el segundo sidebar y los notebooks, estados y etiquetas lo cierran', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page: current }) => {
    const page = current()
    const robot = robotButton(page)

    await expect(robot).toHaveAccessibleName('Agentes')
    await expect(robot).toHaveText('')
    await expect(robot.locator('svg')).toHaveAttribute('data-robot', 'still')
    await expect(agentsSidebar(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Dividido', exact: true }).click()
    await robot.click()

    await expect(robot).toHaveAttribute('aria-current', 'page')
    await expect(agentsSidebar(page).getByRole('heading', { name: 'Notebooks' })).toBeVisible()
    await expect(agentsSidebar(page).locator('[data-robot]')).toHaveAttribute('data-robot', 'blink')
    await expect(agentsSidebar(page).locator('li')).toHaveText([
      'Borradores0',
      'En curso0',
      'Para revisar0',
      'Agentes4'
    ])
    await expect(option(page, 'Borradores')).toHaveAttribute('aria-current', 'page')
    await expect(panelTitle(page)).toHaveText('Borradores')
    await expect(noteTitle(page)).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Buscar notas' })).toHaveCount(0)

    for (const name of ['En curso', 'Para revisar', 'Agentes', 'Borradores']) {
      await option(page, name).click()
      await expect(option(page, name)).toHaveAttribute('aria-current', 'page')
      await expect(panelTitle(page)).toHaveText(name)
      await expect(page.locator('main p')).toContainText('aquí todavía')
    }

    await sidebarItem(page, 'Proyectos').click()
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(listTitle(page)).toHaveText('Proyectos')
    await expect(noteTitle(page)).toHaveValue('Setup de Electron con Vite')
    await expect(robot).not.toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('button', { name: 'Vista previa', exact: true })).toBeVisible()
    await expect(page.locator('main .markdown')).toBeVisible()

    for (const name of ['Activa', 'electron', 'Papelera', 'Favoritas', 'Todas las notas']) {
      await robot.click()
      await expect(agentsSidebar(page)).toBeVisible()
      await page.locator('aside').getByRole('button', { name }).first().click()
      await expect(agentsSidebar(page)).toHaveCount(0)
      await expect(listTitle(page)).toHaveText(name)
    }
  })
})

test('Atrás y Adelante recorren las opciones con los botones y con el atajo', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page: current }) => {
    const page = current()
    const backBtn = page.getByRole('button', { name: 'Atrás', exact: true })
    const forwardBtn = page.getByRole('button', { name: 'Adelante', exact: true })
    const first = await noteTitle(page).inputValue()

    await robotButton(page).click()
    await option(page, 'En curso').click()
    await option(page, 'Para revisar').click()
    await option(page, 'Agentes').click()
    await expect(forwardBtn).toBeDisabled()

    await backBtn.click()
    await expect(panelTitle(page)).toHaveText('Para revisar')
    await expect(option(page, 'Para revisar')).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('ControlOrMeta+[')
    await expect(panelTitle(page)).toHaveText('En curso')
    await page.keyboard.press('ControlOrMeta+[')
    await expect(panelTitle(page)).toHaveText('Borradores')
    await backBtn.click()
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(noteTitle(page)).toHaveValue(first)
    await expect(backBtn).toBeDisabled()

    await forwardBtn.click()
    await expect(panelTitle(page)).toHaveText('Borradores')
    await page.keyboard.press('ControlOrMeta+]')
    await expect(panelTitle(page)).toHaveText('En curso')
    await page.keyboard.press('ControlOrMeta+]')
    await expect(panelTitle(page)).toHaveText('Para revisar')
    await forwardBtn.click()
    await expect(panelTitle(page)).toHaveText('Agentes')

    await sidebarItem(page, 'Ideas').first().click()
    await expect(listTitle(page)).toHaveText('Ideas')
    await page.keyboard.press('ControlOrMeta+[')
    await expect(panelTitle(page)).toHaveText('Agentes')
  })
})

test('cuenta los pendientes y se abre en lo más urgente', async () => {
  test.setTimeout(90_000)
  await withApp(async ({ page, reopenWith }) => {
    await seedRequests(page(), 3)
    await reopenWith(['draft', 'draft', 'draft'])

    await expect(robotButton(page())).toHaveText('3')
    await expect(robotButton(page())).toHaveAccessibleName('Agentes: 3 en borrador')
    await robotButton(page()).click()
    await expect(panelTitle(page())).toHaveText('Borradores')
    await expect(count(page(), 'drafts')).toHaveText('3')

    await reopenWith(['draft', 'review', 'accepted'])
    await expect(robotButton(page())).toHaveText('2')
    await expect(robotButton(page()).locator('svg')).toHaveAttribute('data-robot', 'still')
    await robotButton(page()).click()
    await expect(panelTitle(page())).toHaveText('Para revisar')
    await expect(count(page(), 'review')).toHaveText('1')

    await reopenWith(['draft', 'review', 'working'])
    await expect(robotButton(page())).toHaveAccessibleName(
      'Agentes: 1 en curso, 1 para revisar, 1 en borrador'
    )
    await expect(robotButton(page()).locator('svg')).toHaveAttribute('data-robot', 'working')
    await robotButton(page()).click()
    await expect(panelTitle(page())).toHaveText('En curso')
    await expect(agentsSidebar(page()).locator('[data-robot]')).toHaveAttribute(
      'data-robot',
      'working'
    )
    await expect(count(page(), 'working')).toHaveText('1')

    // The note of the first request (the draft) goes to the trash: it stops counting
    await page().evaluate(async () => {
      const [first] = await window.api.requests.list()
      await window.api.notes.trash(first.noteId)
    })
    await reopenWith(['draft', 'review', 'working'])
    await expect(robotButton(page())).toHaveText('2')
    await robotButton(page()).click()
    await expect(count(page(), 'drafts')).toHaveText('0')
    expect(await page().evaluate(() => window.api.requests.list())).toHaveLength(3)
  })
})

test('el robot se anima según el trabajo y respeta reducir movimiento', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page, reopenWith }) => {
    const sidebarEye = (): Locator => robotButton(page()).locator('svg path[class]').first()
    const headerEye = (): Locator => agentsSidebar(page()).locator('svg path[class]').first()
    const animation = (name: string): [string, string] => ['animation-name', name]

    await page().emulateMedia({ reducedMotion: 'no-preference' })
    await robotButton(page()).click()
    await expect(sidebarEye()).toHaveCSS(...animation('none'))
    await expect(headerEye()).toHaveCSS(...animation('robot-blink-left'))

    await seedRequests(page(), 1)
    await reopenWith(['working'])
    await page().emulateMedia({ reducedMotion: 'no-preference' })
    await robotButton(page()).click()
    await expect(sidebarEye()).toHaveCSS(...animation('robot-line-a'))
    await expect(headerEye()).toHaveCSS(...animation('robot-line-a'))

    await page().emulateMedia({ reducedMotion: 'reduce' })
    await expect(sidebarEye()).toHaveCSS(...animation('none'))
    await expect(headerEye()).toHaveCSS(...animation('none'))
  })
})

test('con el sidebar oculto o el editor expandido no hay segundo sidebar, y Mod+N crea una nota', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page: current }) => {
    const page = current()
    const expand = page.getByRole('button', { name: 'Expandir editor', exact: true })
    const toggle = page.getByRole('button', { name: 'Alternar sidebar', exact: true })

    await robotButton(page).click()
    await page.keyboard.press('ControlOrMeta+/')
    await expect(page.locator('aside')).toHaveCount(0)
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(panelTitle(page)).toHaveText('Borradores')
    await toggle.click()
    await expect(agentsSidebar(page)).toBeVisible()

    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(page.locator('aside')).toHaveCount(0)
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(panelTitle(page)).toHaveText('Borradores')
    await expand.click()
    await expect(agentsSidebar(page)).toBeVisible()

    await page.keyboard.press('ControlOrMeta+n')
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(listTitle(page)).toHaveText('Todas las notas')
    await expect(noteTitle(page)).toHaveValue('')
    await expect(page.locator('section ul > li')).toHaveCount(5)

    await page.getByRole('button', { name: 'Atrás', exact: true }).click()
    await expect(panelTitle(page)).toHaveText('Borradores')
  })
})

test('el segundo sidebar se ve en claro y en oscuro', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page: current }) => {
    const page = current()
    const themes = {
      dark: {
        surface: 'rgb(0, 27, 34)',
        selected: 'rgb(28, 33, 69)',
        violet: 'rgb(169, 173, 240)',
        open: 'rgb(61, 67, 137)'
      },
      light: {
        surface: 'rgb(238, 232, 213)',
        selected: 'rgb(221, 219, 238)',
        violet: 'rgb(70, 75, 159)',
        open: 'rgb(201, 202, 238)'
      }
    }

    await robotButton(page).click()
    for (const theme of ['dark', 'light'] as const) {
      const expected = themes[theme]
      await page.emulateMedia({ colorScheme: theme })
      await expect(agentsSidebar(page)).toHaveCSS('background-color', expected.surface)
      await expect(option(page, 'Borradores')).toHaveCSS('background-color', expected.selected)
      await expect(option(page, 'Borradores')).toHaveCSS('color', expected.violet)
      await expect(agentsSidebar(page).locator('svg[data-robot]')).toHaveCSS(
        'color',
        expected.violet
      )
      await expect(robotButton(page)).toHaveCSS('background-color', expected.open)
    }
  })
})
