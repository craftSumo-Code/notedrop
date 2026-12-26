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
import { appEnv } from './env'

let dir: string
let app: ElectronApplication
let page: Page
let nav: Locator

const item = (name: string): Locator => nav.getByRole('button', { name, exact: true })
const action = (name: string): Locator => page.getByRole('menuitem', { name, exact: true })
const newNote = (): Locator => page.getByRole('button', { name: 'Nueva nota', exact: true })
const noteNotebook = (): Locator => page.getByTitle('Cambiar notebook')
const firstNotebook = (): Locator => nav.getByRole('button', { name: /^Entrar a / }).first()

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
  nav = page.getByRole('navigation').first()
}

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  await launch()
})

test.afterEach(async () => {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('las notas creadas sin un notebook elegido van al Inbox', async () => {
  for (const [index, view] of ['Todas las notas', 'Favoritas', 'todo', 'Activa'].entries()) {
    await item(view).click()
    await newNote().click()
    await expect(item('Inbox').locator('[aria-hidden="true"]').last()).toHaveText(String(index + 1))
  }

  await item('Personal').click()
  await newNote().click()
  await expect(noteNotebook()).toHaveText('Personal')

  await item('Inbox').click()
  await expect(page.locator('section ul > li')).toHaveCount(4)
  await expect(noteNotebook()).toHaveText('Inbox')
})

test('el Inbox va primero y se puede renombrar, pero no mover ni borrar', async () => {
  await expect(firstNotebook()).toHaveAccessibleName('Entrar a Inbox')

  await item('Inbox').click({ button: 'right' })
  await expect(action('Mover notebook…')).toBeDisabled()
  await expect(action('Borrar notebook…')).toBeDisabled()
  await action('Renombrar notebook…').click()
  const name = page.getByRole('textbox', { name: 'Nombre del notebook' })
  await name.fill('Entrada')
  await name.press('Enter')
  await expect(item('Entrada')).toBeVisible()

  await app.close()
  await launch()
  await expect(firstNotebook()).toHaveAccessibleName('Entrar a Entrada')
  await expect(item('Inbox')).toHaveCount(0)
  await item('Entrada').click({ button: 'right' })
  await expect(action('Mover notebook…')).toBeDisabled()
  await expect(action('Borrar notebook…')).toBeDisabled()
  await page.keyboard.press('Escape')

  await item('Trabajo').click({ button: 'right' })
  await expect(action('Mover notebook…')).toBeEnabled()
  await expect(action('Borrar notebook…')).toBeEnabled()
})
