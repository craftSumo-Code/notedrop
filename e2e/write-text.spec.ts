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
import type { Api } from '../src/shared/types'
import { editorText } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

const IDEA = 'Un cuento de un ratón marinero'

async function withNote(run: (page: Page) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      env: { ...appEnv(join(dir, 'test.db')), NOTEDROP_AGENT_DELAY_FACTOR: '0' }
    })
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await run(page)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const body = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
const question = (page: Page): Locator => page.getByLabel('¿Qué querés que escriba?')
const review = (page: Page): Locator => page.getByRole('group', { name: 'Pedido para revisar' })

async function openBox(page: Page): Promise<void> {
  await page.keyboard.type('/redactar')
  await expect(page.getByRole('option', { name: 'Redactar con IA' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(question(page)).toBeFocused()
}

test('Redactar con IA escribe un texto a partir de una oración', async () => {
  await withNote(async (page) => {
    await body(page).click()
    await page.keyboard.type('Antes\n')
    await openBox(page)
    await expect(page.getByText('Falta la clave de API')).toBeVisible()

    // Cancelling leaves the note as it was
    await page.keyboard.press('Escape')
    await expect(question(page)).toHaveCount(0)
    await expect(body(page)).toBeFocused()
    expect(await editorText(body(page))).toBe('Antes\n')

    await openBox(page)
    await question(page).fill(IDEA)
    await page.keyboard.press('Enter')
    await expect(review(page)).toContainText('Este es un texto de prueba')
    await expect(question(page)).toHaveCount(0)
    expect(await editorText(body(page))).toBe(`Antes\n\n${IDEA}`)

    await review(page).getByRole('button', { name: 'Aceptar', exact: true }).click()
    await expect(review(page)).toHaveCount(0)
    expect(await editorText(body(page))).toContain(`Antes\n\n${IDEA}\n\nEste es un texto de prueba`)
  })
})

test('en una nota vacía la idea es el título, y no se envían otros borradores', async () => {
  await withNote(async (page) => {
    await page.evaluate(async () => {
      const other = (await window.api.notes.list()).find((n) => n.title === 'Checklist de deploy')!
      await window.api.requests.create(other.id, 1, other.body, 'Resumí esto')
    })
    await page.getByRole('textbox', { name: 'Título', exact: true }).fill(IDEA)
    await body(page).click()
    await openBox(page)
    await expect(question(page)).toHaveValue(IDEA)
    await page.getByRole('button', { name: 'Escribir', exact: true }).click()

    await expect(review(page)).toHaveCount(1)
    const requests = await page.evaluate(() => window.api.requests.list())
    expect(requests.map((r) => [r.agentName, r.original, r.status])).toEqual([
      ['Resumidor', expect.any(String), 'draft'],
      ['Redactor', IDEA, 'review']
    ])
    await review(page).getByRole('button', { name: 'Descartar', exact: true }).click()
    await expect(review(page)).toHaveCount(0)
    expect(await editorText(body(page))).toBe(IDEA)
  })
})

test('con un bloque de código sin cerrar no se envía ni se cambia nada', async () => {
  await withNote(async (page) => {
    const text = '```js\nconst a = 1\n\nNotas\n\n'
    await body(page).fill(text)
    await page.keyboard.press('ControlOrMeta+End')
    await openBox(page)
    await question(page).fill(IDEA)
    await page.keyboard.press('Enter')

    await expect(page.getByRole('alert')).toContainText('No se pudo pedir el texto')
    await expect(question(page)).toHaveValue(IDEA)
    expect(await editorText(body(page))).toBe(text)
    expect(await page.evaluate(() => window.api.requests.list())).toEqual([])
  })
})
