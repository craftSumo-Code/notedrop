import { spawnSync } from 'child_process'
import { once } from 'events'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import electronPath from 'electron'
import { TEXT_START, editorText } from './editor-text'
import type { Api } from '../src/shared/types'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

const TEXT = 'Lo último que escribí'

// Same as a full or read-only disk: every write to notes fails until the trigger is dropped
const breakSql = `
  CREATE TRIGGER fail_save BEFORE UPDATE ON notes BEGIN SELECT RAISE(FAIL, 'sin espacio'); END
`
const fixSql = 'DROP TRIGGER fail_save'

const execScript = `
  const db = new (require('better-sqlite3'))(process.argv[1])
  db.exec(process.argv[2])
  db.close()
`

const readScript = `
  const db = new (require('better-sqlite3'))(process.argv[1], { readonly: true })
  console.log(JSON.stringify(db.prepare('SELECT body FROM notes').all().map((n) => n.body)))
  db.close()
`

const readRequestsScript = `
  const db = new (require('better-sqlite3'))(process.argv[1], { readonly: true })
  console.log(JSON.stringify(db.prepare('SELECT line, original FROM requests').all()))
  db.close()
`

function runInDb(script: string, ...args: string[]): string {
  const result = spawnSync(electronPath as unknown as string, ['-e', script, ...args], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    throw new Error(result.stderr)
  }
  return result.stdout
}

const savedBodies = (dbPath: string): string[] => JSON.parse(runInDb(readScript, dbPath))

async function withApp(
  run: (app: ElectronApplication, page: Page, dbPath: string) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  const app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
  const child = app.process()

  try {
    await run(app, await app.firstWindow(), dbPath)
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill('SIGKILL')
      await exited
    }
    // Electron's helper processes can outlive the main one for a moment
    await expect(() => rmSync(dir, { recursive: true, force: true })).toPass({ timeout: 5_000 })
  }
}

/** Real key presses: Chromium ignores beforeunload on pages the user hasn't touched. */
async function write(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: 'Texto de la nota', exact: true }).click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(TEXT)
}

async function closeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    setImmediate(() => BrowserWindow.getAllWindows()[0].close())
  })
}

/** Answers the native dialog with the given button and counts how many times it is shown. */
async function answerDialog(app: ElectronApplication, button: number): Promise<void> {
  await app.evaluate(({ dialog }, choice) => {
    const shown = globalThis as unknown as { dialogs: number }
    shown.dialogs = 0
    dialog.showMessageBoxSync = () => {
      shown.dialogs++
      return choice
    }
  }, button)
}

const dialogsShown = (app: ElectronApplication): Promise<number> =>
  app.evaluate(() => (globalThis as unknown as { dialogs: number }).dialogs)

test('cerrar la ventana justo después de escribir guarda el texto', async () => {
  await withApp(async (app, page, dbPath) => {
    await write(page)
    const closed = page.waitForEvent('close')
    await closeWindow(app)
    await closed
    expect(savedBodies(dbPath)).toContain(TEXT)
  })
})

test('cerrar justo después de escribir arriba de un borrador guarda dónde quedó', async () => {
  await withApp(async (app, page, dbPath) => {
    await page.evaluate(async () => {
      const [note] = await window.api.notes.list()
      await window.api.notes.update(note.id, { title: note.title, body: 'Párrafo' })
      await window.api.requests.create(note.id, 1, 'Párrafo', 'Resumí esto')
    })
    await page.reload()
    await expect(page.locator('[data-request-row]')).toHaveCount(1)

    await page.getByText('Párrafo', { exact: true }).last().click()
    await page.keyboard.press(TEXT_START)
    await page.keyboard.type('Arriba')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    const closed = page.waitForEvent('close')
    await closeWindow(app)
    await closed

    expect(savedBodies(dbPath)).toContain('Arriba\n\nPárrafo')
    expect(JSON.parse(runInDb(readRequestsScript, dbPath))).toEqual([
      { line: 3, original: 'Párrafo' }
    ])
  })
})

test('salir de la app justo después de escribir guarda el texto', async () => {
  await withApp(async (app, page, dbPath) => {
    await write(page)
    const closed = app.waitForEvent('close')
    await app.evaluate(({ app }) => {
      setImmediate(() => app.quit())
    })
    await closed
    expect(savedBodies(dbPath)).toContain(TEXT)
  })
})

test('si falla el guardado avisa, y Reintentar lo guarda', async () => {
  await withApp(async (_app, page, dbPath) => {
    runInDb(execScript, dbPath, breakSql)
    await write(page)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('No se pudieron guardar los últimos cambios')
    expect(savedBodies(dbPath)).not.toContain(TEXT)

    runInDb(execScript, dbPath, fixSql)
    await alert.getByRole('button', { name: 'Reintentar' }).click()
    await expect(alert).toHaveCount(0)
    expect(savedBodies(dbPath)).toContain(TEXT)
  })
})

test('si no se puede guardar al cerrar, pregunta y deja volver a la nota', async () => {
  await withApp(async (app, page, dbPath) => {
    runInDb(execScript, dbPath, breakSql)
    await answerDialog(app, 0)
    await write(page)
    await closeWindow(app)

    await expect.poll(() => dialogsShown(app)).toBe(1)
    await expect(page.getByRole('alert')).toBeVisible()
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    await expect.poll(() => editorText(body)).toBe(TEXT)
  })
})

test('si no se puede guardar al cerrar, permite cerrar sin guardar', async () => {
  await withApp(async (app, page, dbPath) => {
    runInDb(execScript, dbPath, breakSql)
    await answerDialog(app, 1)
    await write(page)
    const closed = page.waitForEvent('close')
    await closeWindow(app)
    await closed
    expect(savedBodies(dbPath)).not.toContain(TEXT)
  })
})
