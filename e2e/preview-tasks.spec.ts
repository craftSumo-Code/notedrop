import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type Locator, type Page } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import type { AgentRequest, Api } from '../src/shared/types'
import { editorText } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

const LIST = '- [ ] pan\n- [x] leche\n  1. [ ] descremada'
const QUOTE = '> - [ ] citada'
const BODY = [LIST, 'Texto', QUOTE].join('\n\n')

async function withNote(run: (page: Page) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      env: { ...appEnv(join(dir, 'test.db')), NOTEDROP_AGENT_DELAY_FACTOR: '100' }
    })
    const page = await app.firstWindow()
    await expect(page.locator('section ul > li').first()).toBeVisible()
    await page.evaluate(async (body) => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Compras', body })
    }, BODY)
    await page.reload()
    await expect(note(page)).toBeVisible()
    await run(page)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const note = (page: Page): Locator => page.locator('section ul > li', { hasText: 'Compras' })
const view = (page: Page, name: string): Promise<void> =>
  page.locator('main').getByRole('button', { name, exact: true }).click()
const box = (page: Page, name: string): Locator =>
  page
    .getByRole('region', { name: 'Vista previa', exact: true })
    .getByRole('checkbox', { name, exact: true })
const saved = async (page: Page): Promise<string | undefined> =>
  (await page.evaluate(() => window.api.notes.list())).find((n) => n.title === 'Compras')?.body
const request = async (page: Page): Promise<AgentRequest | undefined> =>
  (await page.evaluate(() => window.api.requests.list())).find((r) => r.prompt === 'Ordenar')

async function addRequest(page: Page): Promise<void> {
  await page.evaluate(async (original) => {
    const found = (await window.api.notes.list()).find((n) => n.title === 'Compras')!
    await window.api.requests.create(found.id, 1, original, 'Ordenar')
  }, LIST)
  await page.reload()
  await expect(note(page)).toBeVisible()
}

test('las tareas se marcan y desmarcan desde la vista previa, y se guardan', async () => {
  await withNote(async (page) => {
    await view(page, 'Vista previa')
    await expect(note(page)).toContainText('1 de 4')

    await box(page, 'pan').click()
    await expect(box(page, 'pan')).toBeChecked()
    await expect(note(page)).toContainText('2 de 4')
    await box(page, 'leche').click()
    await expect(box(page, 'leche')).not.toBeChecked()
    await box(page, 'citada').click()

    // With the keyboard the focus stays on the checkbox
    await box(page, 'descremada').focus()
    await page.keyboard.press('Space')
    await expect(box(page, 'descremada')).toBeChecked()
    await expect(box(page, 'descremada')).toBeFocused()

    const expected = '- [x] pan\n- [ ] leche\n  1. [x] descremada\n\nTexto\n\n> - [x] citada'
    await expect.poll(() => saved(page)).toBe(expected)
    await page.reload()
    await view(page, 'Vista previa')
    await expect(box(page, 'pan')).toBeChecked()
  })
})

test('en la vista dividida el cambio llega al editor y se puede deshacer', async () => {
  await withNote(async (page) => {
    await view(page, 'Dividido')
    const editor = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })

    await box(page, 'pan').click()
    const checked = BODY.replace('[ ] pan', '[x] pan')
    await expect.poll(() => editorText(editor)).toBe(checked)
    await expect(editor.locator('.cm-done-task')).toHaveText(['pan', 'leche'])
    await expect.poll(() => saved(page)).toBe(checked)

    await editor.focus()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(box(page, 'pan')).not.toBeChecked()
    await expect.poll(() => saved(page)).toBe(BODY)

    // The task Enter leaves ready is drawn before it has any text
    await editor.fill('- [ ] pan')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    const empty = box(page, 'Tarea sin texto')
    await expect(empty).not.toBeChecked()
    await empty.click()
    await expect.poll(() => editorText(editor)).toBe('- [ ] pan\n- [x] ')
    await expect(empty).toBeChecked()
  })
})

test('un pedido sin enviar sigue a su párrafo, y uno enviado bloquea sus tareas', async () => {
  await withNote(async (page) => {
    await addRequest(page)
    await view(page, 'Vista previa')
    await box(page, 'pan').click()
    const checked = LIST.replace('[ ] pan', '[x] pan')
    await expect.poll(async () => (await request(page))?.original).toBe(checked)

    await view(page, 'Editor')
    await page.locator('main').getByRole('button', { name: 'Enviar todo' }).click()
    await expect(page.getByRole('img', { name: 'Párrafo bloqueado' })).toHaveCount(1)
    for (const name of ['Dividido', 'Vista previa']) {
      await view(page, name)
      await expect(box(page, 'pan')).toBeDisabled()
      await expect(box(page, 'citada')).toBeEnabled()
    }
  })
})
