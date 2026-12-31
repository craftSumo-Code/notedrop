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

const nav = (): Locator => page.getByRole('navigation').first()
const item = (name: string): Locator => nav().getByRole('button', { name, exact: true })
const view = (name: string): Locator =>
  page.getByRole('group', { name: 'Ver como' }).getByRole('button', { name, exact: true })
const column = (name: string): Locator => page.getByRole('region', { name, exact: true })
const cards = (name: string): Locator => column(name).getByRole('listitem')
const title = (): Locator => page.getByRole('textbox', { name: 'Título', exact: true })

const launch = async (): Promise<void> => {
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
}

const addCard = async (columnName: string, name: string): Promise<void> => {
  await column(columnName)
    .getByRole('button', { name: /^Agregar tarjeta/ })
    .click()
  const input = column(columnName).getByRole('textbox')
  await input.fill(name)
  await input.press('Enter')
  await expect(input).toHaveValue('')
  await input.press('Escape')
}

/** With the mouse, as a person does it: the browser sends the drag events. */
const drag = async (card: Locator, target: Locator): Promise<void> => {
  const from = (await card.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + 30, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 50, from.y + 25, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 })
  await page.mouse.up()
}

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  await launch()
  await item('Trabajo').click()
  await view('Tablero').click()
})

test.afterEach(async () => {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('reparte las notas por estado, agrega tarjetas y las mueve arrastrando', async () => {
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Trabajo')
  await expect(cards('Por hacer')).toHaveText([/Checklist de deploy/])

  await addCard('Activa', 'Elegir el ícono')
  await expect(cards('Activa')).toHaveText([/Elegir el ícono/])
  await expect(item('Activa')).toContainText('1')

  await drag(cards('Por hacer').first(), column('Activa'))
  // The last one that moved goes first
  await expect(cards('Activa')).toHaveText([/Checklist de deploy/, /Elegir el ícono/])
  await expect(cards('Por hacer')).toHaveCount(0)
  await expect(item('Activa')).toContainText('2')

  // Dropped on its own column, it stays where it was
  await drag(cards('Activa').last(), column('Activa').getByRole('heading'))
  await expect(cards('Activa')).toHaveText([/Checklist de deploy/, /Elegir el ícono/])

  await drag(cards('Activa').last(), column('Completada'))
  await expect(cards('Completada')).toHaveText([/Elegir el ícono/])
})

test('mueve y descarta con el menú, sin mouse', async () => {
  await addCard('Por hacer', 'Con teclado')
  const more = page.getByRole('button', { name: 'Mover Con teclado', exact: true })

  await more.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem')).toHaveText([
    'Mover a Activa',
    'Mover a En espera',
    'Mover a Completada',
    'Mover a Descartada'
  ])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(cards('En espera')).toHaveText([/Con teclado/])
  await expect(cards('En espera').getByRole('button').first()).toBeFocused()

  await more.click()
  await page.getByRole('menuitem', { name: 'Mover a Descartada' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Con teclado' })).toHaveCount(0)
  await expect(item('Descartada')).toContainText('1')
})

test('abre una tarjeta, vuelve al tablero y lo recuerda al reabrir', async () => {
  await cards('Por hacer').getByRole('button').first().click()
  await expect(title()).toHaveValue('Checklist de deploy')
  await title().fill('Publicar la versión')

  await page.getByRole('button', { name: 'Atrás', exact: true }).click()
  await expect(cards('Por hacer')).toHaveText([/Publicar la versión/])

  // From an open note, both the sidebar and the button lead to the board
  await cards('Por hacer').getByRole('button').first().click()
  await item('Trabajo').click()
  await expect(column('Por hacer')).toBeVisible()
  await cards('Por hacer').getByRole('button').first().click()
  await view('Tablero').click()
  await expect(column('Por hacer')).toBeVisible()

  // Other notebooks are still a list
  await item('Personal').click()
  await expect(column('Por hacer')).toHaveCount(0)
  await expect(title()).toHaveValue('Lecturas pendientes')

  await app.close()
  await launch()
  await item('Trabajo').click()
  await expect(cards('Por hacer')).toHaveText([/Publicar la versión/])

  await view('Lista').click()
  await expect(title()).toHaveValue('Publicar la versión')
  await item('Personal').click()
  await item('Trabajo').click()
  await expect(title()).toHaveValue('Publicar la versión')
})

test('Nueva nota desde el tablero la crea en el notebook, por hacer', async () => {
  await page.keyboard.press('ControlOrMeta+n')
  await expect(title()).toBeFocused()
  await title().fill('Desde el teclado')
  await page.getByRole('button', { name: 'Atrás', exact: true }).click()
  await expect(cards('Por hacer')).toHaveText([/Desde el teclado/, /Checklist de deploy/])
})

test('muestra las tareas de los notebooks de adentro y resiste que se borre', async () => {
  await page.getByTitle('Nuevo notebook').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: /Tareas de un proyecto/ }).check()
  await dialog.getByRole('textbox').fill('Tienda')
  await dialog.getByRole('button', { name: 'Crear', exact: true }).click()

  // Made from the template, it opens as a board with an example in each column
  await item('Tienda').click()
  for (const name of ['Por hacer', 'Activa', 'En espera', 'Completada']) {
    await expect(cards(name)).toHaveCount(1)
    await expect(cards(name)).toContainText('Ejemplo: ')
  }
  await expect(cards('Activa')).toContainText('2 de 3')

  await item('Tienda').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Mover notebook…' }).click()
  await dialog.getByText('Trabajo', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Mover', exact: true }).click()
  await item('Trabajo').click()
  await expect(cards('Activa')).toContainText('Tienda')

  await item('Tienda').click()
  await item('Tienda').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Borrar notebook…' }).click()
  await dialog.getByRole('button', { name: /^Borrar/ }).click()
  // The dialog has a heading of its own
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Trabajo')
  await expect(cards('Por hacer')).toHaveCount(2)
})

test('al volver o al borrar un tablero siempre queda una nota abierta', async () => {
  const back = page.getByRole('button', { name: 'Atrás', exact: true })

  // The board is in the history twice, and is a list by the time it goes back
  await cards('Por hacer').getByRole('button').first().click()
  await view('Tablero').click()
  await view('Lista').click()
  await expect(title()).toHaveValue('Checklist de deploy')
  while (await back.isEnabled()) {
    await back.click()
    await expect(title()).toBeVisible()
  }

  await item('Trabajo').click()
  await view('Tablero').click()
  await item('Trabajo').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Borrar notebook…' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar', exact: true }).click()
  // The dialog has a heading of its own
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Todas las notas')
  await expect(title()).toBeVisible()
})

test('si no se puede mover, avisa y no se lleva el foco después', async () => {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('notes:status')
    ipcMain.handle('notes:status', () => {
      throw new Error('sin permiso')
    })
  })
  await page.getByRole('button', { name: 'Mover Checklist de deploy' }).click()
  await page.getByRole('menuitem', { name: 'Mover a Activa' }).click()
  await expect(page.getByRole('alert')).toHaveText('No se pudo mover la tarjeta.')
  await expect(cards('Por hacer')).toHaveCount(1)

  // Added without its status: it is on the board, and trying again must not repeat it
  await column('Activa')
    .getByRole('button', { name: /^Agregar tarjeta/ })
    .click()
  const input = column('Activa').getByRole('textbox')
  await input.fill('Nueva')
  await input.press('Enter')
  await expect(cards('Por hacer')).toHaveCount(2)
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await input.press('Escape')
  await expect(column('Activa').getByRole('button', { name: /^Agregar tarjeta/ })).toBeFocused()
})
