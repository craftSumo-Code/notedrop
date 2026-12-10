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

const PARENT = 'Trabajo'
const CHILD = 'Clientes'
const NOTE = 'Setup de Electron con Vite'

type Locators = {
  sidebarItem: (name: string) => Locator
  count: (name: string) => Locator
  open: (name: string) => Locator
  close: (name: string) => Locator
  enter: (name: string) => Locator
  addIn: (name: string) => Locator
  back: Locator
  notebookName: Locator
  items: Locator
  listTitle: Locator
  noteInList: (title: string) => Locator
  notebookButton: Locator
  menuItem: (name: string) => Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')
  const sidebarItem = (name: string): Locator => nav.getByRole('button', { name, exact: true })

  return {
    sidebarItem,
    count: (name) => sidebarItem(name).locator('span[aria-hidden="true"]'),
    open: (name) => nav.getByRole('button', { name: `Abrir ${name}`, exact: true }),
    close: (name) => nav.getByRole('button', { name: `Cerrar ${name}`, exact: true }),
    enter: (name) => nav.getByRole('button', { name: `Entrar a ${name}`, exact: true }),
    addIn: (name) => nav.getByTitle(`Nuevo notebook en ${name}`, { exact: true }),
    back: nav.getByRole('button', { name: 'Volver a todos los notebooks' }),
    notebookName: page.getByRole('textbox', { name: 'Nombre del notebook', exact: true }),
    items: page.locator('section ul > li'),
    listTitle: page.locator('section h2'),
    noteInList: (title) => section.getByRole('button', { name: new RegExp(`^${title}`) }),
    notebookButton: page.getByTitle('Cambiar notebook'),
    menuItem: (name) => page.getByRole('menuitem', { name, exact: true })
  }
}

test('muestra los notebooks como árbol y el padre lista las notas de sus hijos', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    let ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.open(PARENT)).toHaveCount(0)
    await expect(ui.close(PARENT)).toHaveCount(0)

    await ui.sidebarItem(PARENT).hover()
    await ui.enter(PARENT).click()
    await ui.addIn(PARENT).click()
    await ui.notebookName.fill(CHILD)
    await ui.notebookName.press('Enter')
    await expect(ui.notebookName).toHaveCount(0)
    await ui.back.click()
    await ui.sidebarItem('Todas las notas').click()
    await ui.open(PARENT).click()
    await expect(ui.close(PARENT)).toBeVisible()
    await expect(ui.sidebarItem(CHILD)).toBeVisible()
    await expect(ui.open(CHILD)).toHaveCount(0)
    await expect(ui.close(CHILD)).toHaveCount(0)
    await expect(ui.open('Personal')).toHaveCount(0)

    await ui.noteInList(NOTE).click()
    await ui.notebookButton.click()
    await ui.menuItem(CHILD).click()
    await expect(ui.notebookButton).toHaveText(CHILD)
    await expect(ui.count(CHILD)).toHaveText('1')
    await expect(ui.count(PARENT)).toHaveText('2')
    await expect(ui.count('Todas las notas')).toHaveText('4')

    await ui.sidebarItem(PARENT).click()
    await expect(ui.listTitle).toHaveText(PARENT)
    await expect(ui.items).toHaveCount(2)
    await expect(ui.noteInList(NOTE)).toBeVisible()

    await ui.sidebarItem(CHILD).click()
    await expect(ui.listTitle).toHaveText(CHILD)
    await expect(ui.items).toHaveCount(1)

    await ui.close(PARENT).click()
    await expect(ui.sidebarItem(CHILD)).toHaveCount(0)
    await expect(ui.open(PARENT)).toBeVisible()

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.sidebarItem(CHILD)).toHaveCount(0)
    await ui.open(PARENT).click()
    await expect(ui.sidebarItem(CHILD)).toBeVisible()
    await expect(ui.count(PARENT)).toHaveText('2')

    await ui.sidebarItem(CHILD).click()
    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(ui.items).toHaveCount(2)
    await expect(ui.notebookButton).toHaveText(CHILD)
    await expect(ui.count(PARENT)).toHaveText('3')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
