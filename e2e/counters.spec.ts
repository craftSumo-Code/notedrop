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

type Locators = {
  sidebarItem: (name: string) => Locator
  count: (name: string) => Locator
  addNotebook: Locator
  notebookName: Locator
  items: Locator
  search: Locator
  newNote: Locator
  star: Locator
  tagMenuButton: Locator
  menuItem: (name: string) => Locator
  moveToTrash: Locator
  emptyTrash: Locator
  confirmEmpty: Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')
  const sidebarItem = (name: string): Locator => nav.getByRole('button', { name, exact: true })

  return {
    sidebarItem,
    count: (name) => sidebarItem(name).locator('span[aria-hidden="true"]'),
    addNotebook: page.getByTitle('Nuevo notebook'),
    notebookName: page.getByRole('textbox', { name: 'Nombre del notebook', exact: true }),
    items: page.locator('section ul > li'),
    search: page.getByRole('textbox', { name: 'Buscar notas', exact: true }),
    newNote: page.getByRole('button', { name: 'Nueva nota', exact: true }),
    star: page.getByRole('button', { name: 'Favorita', exact: true }),
    tagMenuButton: page.getByRole('button', { name: '+ etiqueta', exact: true }),
    menuItem: (name) => page.getByRole('menuitem', { name, exact: true }),
    moveToTrash: page.getByRole('button', { name: 'Mover a la papelera', exact: true }),
    emptyTrash: page.getByRole('button', { name: 'Vaciar papelera', exact: true }),
    confirmEmpty: section.getByRole('button', { name: 'Borrar', exact: true })
  }
}

test('los contadores salen de la base y cambian al crear y borrar', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    let ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.count('Todas las notas')).toHaveText('4')
    await expect(ui.count('Favoritas')).toHaveText('0')
    await expect(ui.count('Papelera')).toHaveText('0')
    await expect(ui.count('Trabajo')).toHaveText('1')
    await expect(ui.count('Proyectos')).toHaveText('1')
    await expect(ui.count('Personal')).toHaveText('1')
    await expect(ui.count('Ideas')).toHaveText('1')
    await expect(ui.count('ideas')).toHaveText('0')
    await expect(ui.count('todo')).toHaveText('0')

    await ui.addNotebook.click()
    await ui.notebookName.fill('Recetas')
    await ui.notebookName.press('Enter')
    await expect(ui.count('Recetas')).toHaveText('0')

    await ui.newNote.click()
    await expect(ui.items).toHaveCount(5)
    await expect(ui.count('Todas las notas')).toHaveText('5')
    await expect(ui.count('Inbox')).toHaveText('1')
    await expect(ui.count('Trabajo')).toHaveText('1')
    await expect(ui.count('Recetas')).toHaveText('0')

    await ui.star.click()
    await expect(ui.count('Favoritas')).toHaveText('1')

    await ui.tagMenuButton.click()
    await ui.menuItem('todo').click()
    await expect(ui.count('todo')).toHaveText('1')
    await expect(ui.count('Todas las notas')).toHaveText('5')

    await ui.search.fill('zzz')
    await expect(ui.items).toHaveCount(0)
    await expect(ui.count('Todas las notas')).toHaveText('5')
    await expect(ui.count('todo')).toHaveText('1')
    await ui.search.fill('')
    await expect(ui.items).toHaveCount(5)

    await ui.moveToTrash.click()
    await expect(ui.items).toHaveCount(4)
    await expect(ui.count('Todas las notas')).toHaveText('4')
    await expect(ui.count('Inbox')).toHaveText('0')
    await expect(ui.count('Favoritas')).toHaveText('0')
    await expect(ui.count('todo')).toHaveText('0')
    await expect(ui.count('Papelera')).toHaveText('1')

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.count('Todas las notas')).toHaveText('4')
    await expect(ui.count('Favoritas')).toHaveText('0')
    await expect(ui.count('Papelera')).toHaveText('1')
    await expect(ui.count('Trabajo')).toHaveText('1')
    await expect(ui.count('Recetas')).toHaveText('0')
    await expect(ui.count('todo')).toHaveText('0')

    await ui.sidebarItem('Papelera').click()
    await expect(ui.items).toHaveCount(1)
    await ui.emptyTrash.click()
    await ui.confirmEmpty.click()
    await expect(ui.items).toHaveCount(0)
    await expect(ui.count('Papelera')).toHaveText('0')
    await expect(ui.count('Todas las notas')).toHaveText('4')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
