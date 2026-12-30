import { execFileSync } from 'child_process'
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
import { selectLine } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api; changes: string[][]; stopListening: () => void }

type Session = {
  app: () => ElectronApplication
  page: () => Page
  reopen: () => Promise<void>
  /** Read straight from the database file, so it also works with no window open. */
  savedStatuses: () => string[]
}

/** `factor` shortens or stretches how long the simulated agents take. */
async function withApp(factor: string, run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const db = join(dir, 'test.db')
  let app: ElectronApplication | undefined
  let page: Page
  const open = async (): Promise<void> => {
    app = await _electron.launch({
      args: ['.'],
      env: { ...appEnv(db), NOTEDROP_AGENT_DELAY_FACTOR: factor }
    })
    page = await app.firstWindow()
    await expect(robot(page)).toBeVisible()
  }

  try {
    await open()
    await run({
      app: () => app!,
      page: () => page,
      reopen: async () => {
        await app!.close()
        await open()
      },
      savedStatuses: () =>
        execFileSync(
          'sqlite3',
          ['-readonly', '-cmd', '.timeout 2000', db, 'SELECT status FROM requests'],
          { encoding: 'utf8' }
        )
          .split('\n')
          .filter(Boolean)
    })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const robot = (page: Page): Locator =>
  page.locator('aside').getByRole('button', { name: /^Agentes/ })

const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())

const statuses = async (page: Page): Promise<string[]> =>
  (await requests(page)).map((r) => r.status)

/** Leaves one draft for the Resumidor and one for the Corrector. */
const addDrafts = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const [note] = await window.api.notes.list()
    await window.api.requests.create(note.id, 1, note.body, 'Resumí esto')
    await window.api.requests.create(note.id, 1, 'tendrian q ver', 'Corregí la ortografía')
  })

const PARAGRAPHS = ['tendrian q ver esto', 'Resumir este texto. Con otra oración']
const BODY = [...PARAGRAPHS, 'Párrafo libre'].join('\n\n')

/** A new note open in the editor, with a draft on each of the first two paragraphs. */
async function addNoteWithDrafts(page: Page): Promise<string> {
  const id = await page.evaluate(
    async ([body, first, second]) => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Agentes trabajando', body })
      await window.api.requests.create(note.id, 1, first, 'Corregí la ortografía')
      await window.api.requests.create(note.id, 3, second, 'Resumí esto')
      return note.id
    },
    [BODY, ...PARAGRAPHS]
  )
  await page.reload()
  await expect(page.locator('[data-request-row]')).toHaveCount(2)
  return id
}

test('al enviar y al terminar cada uno, la pantalla se entera sola', async () => {
  await withApp('0.3', async ({ page }) => {
    await addDrafts(page())
    await page().evaluate(() => {
      window.changes = []
      window.stopListening = window.api.requests.onChanged((changed) => {
        window.changes.push(changed.map((r) => `${r.agentName} ${r.status}`))
      })
    })

    const sent = await page().evaluate(() => window.api.requests.sendAll())
    expect(sent.map((r) => r.status)).toEqual(['working', 'working'])
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en curso')

    await expect(robot(page())).toHaveAccessibleName('Agentes: 1 en curso, 1 para revisar')
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 para revisar')
    expect(await page().evaluate(() => window.changes)).toEqual([
      ['Resumidor working', 'Corrector working'],
      ['Corrector review'],
      ['Resumidor review']
    ])
    expect((await requests(page()))[1].result).toBe('tendrían que ver')

    await page().evaluate(async () => {
      window.stopListening()
      const [note] = await window.api.notes.list()
      await window.api.requests.create(note.id, 1, 'Uno', 'Corregí')
      await window.api.requests.sendAll()
    })
    await expect(robot(page())).toHaveAccessibleName('Agentes: 3 para revisar')
    expect(await page().evaluate(() => window.changes.length)).toBe(3)
  })
})

test('detener todo, y cerrar la app con agentes trabajando, los devuelve a borrador', async () => {
  await withApp('100', async ({ page, reopen }) => {
    await addDrafts(page())

    await page().evaluate(() => window.api.requests.sendAll())
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en curso')
    const stopped = await page().evaluate(() => window.api.requests.stopAll())
    expect(stopped.map((r) => r.status)).toEqual(['draft', 'draft'])
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en borrador')

    await page().evaluate(() => window.api.requests.sendAll())
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en curso')
    await reopen()

    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en borrador')
    expect(await statuses(page())).toEqual(['draft', 'draft'])
  })
})

test('escribir arriba mientras trabajan y detener deja cada borrador en su párrafo', async () => {
  await withApp('100', async ({ page, reopen }) => {
    const noteId = await addNoteWithDrafts(page())
    const rows = (): Locator => page().locator('[data-request-row]')
    const marked = (): Locator => page().locator('.cm-line[data-request-number]')
    const savedBody = async (): Promise<string | undefined> =>
      (await page().evaluate(() => window.api.notes.list())).find((n) => n.id === noteId)?.body

    await page().evaluate(() => window.api.requests.sendAll())
    await expect(rows()).toHaveCount(0)
    await page().getByText(PARAGRAPHS[0], { exact: true }).click()
    await page().keyboard.press('Home')
    // Its paragraph is locked: the new one has to be apart before anything is written in it
    await page().keyboard.press('Enter')
    await page().keyboard.press('Enter')
    await page().keyboard.press('ArrowUp')
    await page().keyboard.press('ArrowUp')
    await page().keyboard.type('Arriba')
    await page().evaluate(() => window.api.requests.stopAll())

    await expect(rows()).toHaveCount(2)
    await expect(marked()).toHaveText(PARAGRAPHS)
    await expect.poll(savedBody).toBe(`Arriba\n\n${BODY}`)

    await reopen()
    await page().locator('section ul > li', { hasText: 'Agentes trabajando' }).click()

    await expect(rows()).toHaveCount(2)
    await expect(marked()).toHaveText(PARAGRAPHS)
  })
})

test('la caja abierta conserva el texto y el foco mientras los agentes terminan', async () => {
  await withApp('0.6', async ({ page }) => {
    await addNoteWithDrafts(page())
    await selectLine(page().getByText('Párrafo libre', { exact: true }))
    await page().getByRole('button', { name: 'Pedir algo sobre este párrafo' }).click()
    const field = page().locator('[data-request-box] input')
    await field.fill('Resum')

    await page().evaluate(() => window.api.requests.sendAll())
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 en curso')
    await expect.poll(() => statuses(page()), { timeout: 15_000 }).toEqual(['review', 'review'])
    await expect(robot(page())).toHaveAccessibleName('Agentes: 2 para revisar')

    await expect(field).toHaveValue('Resum')
    await expect(field).toBeFocused()
  })
})

test('en macOS, sin ventanas los agentes terminan y la ventana nueva lo muestra', async () => {
  test.skip(process.platform !== 'darwin', 'solo macOS deja la app abierta sin ventanas')
  await withApp('0.6', async ({ app, page, savedStatuses }) => {
    await addDrafts(page())
    await page().evaluate(() => window.api.requests.sendAll())

    await app().evaluate(({ BrowserWindow }) => {
      for (const open of BrowserWindow.getAllWindows()) open.close()
    })
    await expect.poll(() => app().windows().length).toBe(0)
    await expect.poll(savedStatuses, { timeout: 15_000 }).toEqual(['review', 'review'])

    const opened = app().waitForEvent('window')
    await app().evaluate(({ app }) => {
      app.emit('activate')
    })

    await expect(robot(await opened)).toHaveAccessibleName('Agentes: 2 para revisar')
  })
})
