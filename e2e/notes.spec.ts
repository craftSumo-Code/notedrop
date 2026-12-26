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
import { editorText } from './editor-text'
import { appEnv } from './env'

const TITLE = 'Nota de prueba e2e'
const BODY = 'Primera línea\nSegunda línea'

const readScript = `
  const db = new (require('better-sqlite3'))(process.argv[1], { readonly: true })
  const row = db.prepare('SELECT title, body FROM notes ORDER BY updated_at DESC LIMIT 1').get()
  console.log(JSON.stringify(row))
  db.close()
`

type Locators = { items: Locator; firstNote: Locator; title: Locator; body: Locator }

function locators(page: Page): Locators {
  return {
    items: page.locator('section ul > li'),
    firstNote: page.locator('section ul > li button').first(),
    title: page.getByRole('textbox', { name: 'Título', exact: true }),
    body: page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
  }
}

function newestNote(dbPath: string): { title: string; body: string } {
  const result = spawnSync(electronPath as unknown as string, ['-e', readScript, dbPath], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    throw new Error(result.stderr)
  }
  return JSON.parse(result.stdout)
}

test('crea una nota, la escribe y sigue igual al reabrir la app', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    const before = locators(page)

    await expect(before.items).toHaveCount(4)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(before.items).toHaveCount(5)
    await expect(before.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(before.title).toHaveValue('')

    await before.title.fill(TITLE)
    await before.body.fill(BODY)

    const saved = expect.poll(() => newestNote(dbPath), { timeout: 5_000 })
    await saved.toEqual({ title: TITLE, body: BODY })

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    const after = locators(page)

    await expect(after.items).toHaveCount(5)
    await expect(after.firstNote).toContainText(TITLE)
    await expect(after.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(after.title).toHaveValue(TITLE)
    await expect.poll(() => editorText(after.body)).toBe(BODY)
    await expect(page.getByText('Editado ahora')).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
