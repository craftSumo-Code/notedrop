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
let dialog: Locator

const item = (name: string): Locator => nav.getByRole('button', { name, exact: true })
const listTitle = (): Locator => page.locator('section').getByRole('heading').first()
const note = (title: string): Locator => page.locator('section').getByText(title, { exact: true })

async function choose(name: string, action: string): Promise<void> {
  await item(name).click({ button: 'right' })
  await page.getByRole('menuitem', { name: action, exact: true }).click()
}

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
  nav = page.getByRole('navigation').first()
  dialog = page.getByRole('dialog')
}

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  await launch()
})

test.afterEach(async () => {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('renombra un notebook y rechaza un nombre repetido', async () => {
  await item('Trabajo').click()
  await choose('Trabajo', 'Renombrar notebook…')
  const name = dialog.getByRole('textbox', { name: 'Nombre del notebook' })
  await expect(name).toHaveValue('Trabajo')
  await expect(name).toBeFocused()

  await name.fill('Ideas')
  await name.press('Enter')
  await expect(dialog.getByRole('alert')).toBeVisible()

  await name.fill('Oficina')
  await name.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(item('Oficina')).toBeVisible()
  await expect(item('Trabajo')).toHaveCount(0)
  await expect(listTitle()).toHaveText('Oficina')
  await expect(page.locator('main').getByText('Oficina', { exact: true })).toBeVisible()
})

test('borrar un notebook raíz pide destino y conserva notas y notebooks de adentro', async () => {
  await item('Trabajo').hover()
  await item('Entrar a Trabajo').click()
  await nav.getByTitle('Nuevo notebook en Trabajo', { exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Nombre del notebook' }).fill('Clientes')
  await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
  await item('Volver a todos los notebooks').click()
  await item('Trabajo').click()

  await choose('Trabajo', 'Borrar notebook…')
  await dialog.getByRole('combobox', { name: 'Mover las notas a' }).selectOption('Personal')
  await dialog.getByRole('button', { name: 'Borrar', exact: true }).click()

  await expect(dialog).toHaveCount(0)
  await expect(item('Trabajo')).toHaveCount(0)
  await expect(item('Clientes')).toBeVisible()
  await expect(listTitle()).toHaveText('Todas las notas')
  await item('Personal').click()
  await expect(note('Checklist de deploy')).toBeVisible()

  await app.close()
  await launch()
  await expect(item('Clientes')).toBeVisible()
  await expect(item('Trabajo')).toHaveCount(0)
  await item('Personal').click()
  await expect(note('Checklist de deploy')).toBeVisible()
})

test('cancelar no borra el notebook', async () => {
  await choose('Trabajo', 'Borrar notebook…')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(item('Trabajo')).toBeVisible()
})

test('renombra y borra una etiqueta sin borrar sus notas', async () => {
  await item('todo').click()
  await page.locator('#new-note').click()
  await page.getByPlaceholder('Sin título').fill('Con etiqueta')

  await choose('todo', 'Renombrar etiqueta…')
  await dialog.getByRole('textbox', { name: 'Nombre de la etiqueta' }).fill('pendiente')
  await dialog.getByRole('button', { name: 'Renombrar', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(listTitle()).toHaveText('pendiente')
  await expect(page.getByRole('button', { name: 'Quitar pendiente' })).toBeVisible()

  await choose('pendiente', 'Borrar etiqueta…')
  await expect(dialog).toContainText('Se quita de 1 nota. Las notas no se borran.')
  await dialog.getByRole('button', { name: 'Borrar', exact: true }).click()
  await expect(item('pendiente')).toHaveCount(0)
  await expect(listTitle()).toHaveText('Todas las notas')
  await expect(note('Con etiqueta')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quitar pendiente' })).toHaveCount(0)
})

test('el menú de una etiqueta al pie de la ventana entra completo', async () => {
  await page.setViewportSize({ width: 1100, height: 520 })
  await item('todo').scrollIntoViewIfNeeded()
  await item('todo').click({ button: 'right' })
  const box = (await page.getByRole('menu').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(520)
})
