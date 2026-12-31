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
import { editorText } from './editor-text'
import { appEnv } from './env'

let dir: string
let app: ElectronApplication
let page: Page
let nav: Locator

const item = (name: string): Locator => nav.getByRole('button', { name, exact: true })
const title = (): Locator => page.getByRole('heading', { name: 'Plantillas', exact: true })
const use = (name: string): Locator => page.getByRole('button', { name: `Usar ${name}` })
const listTitle = (): Locator => page.locator('section h2')

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
  nav = page.getByRole('navigation').first()
})

test.afterEach(async () => {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('Plantillas está debajo de Todas las notas y muestra las de nota y las de notebook', async () => {
  await expect(nav.getByRole('button').nth(0)).toContainText('Todas las notas')
  await expect(nav.getByRole('button').nth(1)).toHaveText('Plantillas')

  await item('Plantillas').click()
  await expect(title()).toBeVisible()
  await expect(item('Plantillas')).toHaveAttribute('data-selected', 'true')

  const notes = page.getByRole('region', { name: 'Para una nota' }).getByRole('listitem')
  await expect(notes.getByRole('heading')).toHaveText([
    'Reunión',
    'Reporte de bug',
    'Decisión',
    'Plan del día'
  ])
  await expect(notes.first()).toContainText('Anotá lo que se habló')
  await expect(notes.first()).toContainText('Temas · Decisiones · Tareas')

  const notebooks = page.getByRole('region', { name: 'Para un notebook' }).getByRole('listitem')
  await expect(notebooks.getByRole('heading')).toHaveText([
    'Desarrollo de producto',
    'Tareas de un proyecto'
  ])
  await expect(notebooks.first()).toContainText('Features · Bugs')
})

test('usar una plantilla de nota la crea en el Inbox, la abre y se puede volver', async () => {
  await item('Plantillas').click()
  await use('Reunión').click()

  await expect(listTitle()).toHaveText('Inbox')
  await expect(page.locator('section ul > li')).toHaveCount(1)
  await expect(page.locator('section ul > li')).toContainText('Reunión del ')
  const text = await editorText(page.locator('.cm-content'))
  expect(text).toContain('## Temas')
  expect(text).toContain('- [ ] ')

  await page.getByRole('button', { name: 'Atrás', exact: true }).click()
  await expect(title()).toBeVisible()
  await page.keyboard.press('ControlOrMeta+n')
  await expect(listTitle()).toHaveText('Todas las notas')
})

test('usar una plantilla de notebook pide el nombre, lo crea y lo abre', async () => {
  await item('Plantillas').click()
  await use('Desarrollo de producto').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio', { name: /Desarrollo de producto/ })).toBeChecked()

  // A name that is taken keeps the dialog open
  const name = dialog.getByRole('textbox', { name: 'Nombre del notebook' })
  await name.fill('Trabajo')
  await name.press('Enter')
  await expect(dialog.getByRole('alert')).toBeVisible()

  await name.fill('AIBR')
  await name.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(listTitle()).toHaveText('AIBR')
  const rows = page.locator('section ul > li')
  await expect(rows).toHaveCount(9)
  await expect(rows.first()).toContainText('Ejemplo: Guardar productos en favoritos')
  expect(await editorText(page.locator('.cm-content'))).toContain('## Criterios de aceptación')
  await expect(item('AIBR')).toHaveAttribute('data-selected', 'true')
  await expect(item('Features')).toBeVisible()
  await expect(item('Web')).toBeVisible()

  // Each notebook shows how to write its notes
  await item('Bugs').click()
  await expect(rows).toHaveCount(1)
  expect(await editorText(page.locator('.cm-content'))).toContain('## Pasos para reproducirlo')
})
