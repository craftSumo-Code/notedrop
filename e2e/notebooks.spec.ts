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

const NAME = 'Recetas'
const NOTE = 'Checklist de deploy'

type Locators = {
  nav: Locator
  sidebarItem: (name: string) => Locator
  allNotes: Locator
  addNotebook: Locator
  notebookName: Locator
  items: Locator
  firstNote: Locator
  listTitle: Locator
  noteInList: (title: string) => Locator
  notebookButton: Locator
  menuItem: (name: string) => Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')

  return {
    nav,
    sidebarItem: (name) => nav.getByRole('button', { name, exact: true }),
    allNotes: nav.getByRole('button', { name: /^Todas las notas/ }),
    addNotebook: page.getByTitle('Nuevo notebook'),
    notebookName: page.getByRole('textbox', { name: 'Nombre del notebook', exact: true }),
    items: page.locator('section ul > li'),
    firstNote: page.locator('section ul > li button').first(),
    listTitle: page.locator('section h2'),
    noteInList: (title) => section.getByRole('button', { name: new RegExp(`^${title}`) }),
    notebookButton: page.getByTitle('Cambiar notebook'),
    menuItem: (name) => page.getByRole('menuitem', { name, exact: true })
  }
}

test('crea un notebook, mueve una nota y filtra la lista', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    const before = locators(page)

    await expect(before.items).toHaveCount(4)
    await expect(before.allNotes).toHaveAttribute('data-selected', 'true')
    await expect(before.listTitle).toHaveText('Todas las notas')

    await before.addNotebook.click()
    await expect(before.notebookName).toBeVisible()
    await before.notebookName.fill(NAME)
    await before.notebookName.press('Enter')
    await expect(before.sidebarItem(NAME)).toBeVisible()
    await expect(before.notebookName).toHaveCount(0)
    await expect(before.items).toHaveCount(4)

    await before.noteInList(NOTE).click()
    await expect(before.notebookButton).toHaveText('Trabajo')

    await before.notebookButton.click()
    await before.menuItem(NAME).click()
    await expect(before.notebookButton).toHaveText(NAME)
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(before.firstNote).toContainText(NOTE)
    await expect(before.firstNote).toContainText(NAME)

    await before.sidebarItem(NAME).click()
    await expect(before.sidebarItem(NAME)).toHaveAttribute('data-selected', 'true')
    await expect(before.items).toHaveCount(1)
    await expect(before.firstNote).toContainText(NOTE)
    await expect(before.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(before.listTitle).toHaveText(NAME)

    await before.sidebarItem('Trabajo').click()
    await expect(before.items).toHaveCount(0)
    await expect(page.getByText('Elegí una nota')).toBeVisible()

    await before.allNotes.click()
    await expect(before.items).toHaveCount(4)

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    const after = locators(page)

    await after.sidebarItem(NAME).click()
    await expect(after.items).toHaveCount(1)
    await expect(after.firstNote).toContainText(NOTE)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(after.items).toHaveCount(2)
    await expect(after.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(after.notebookButton).toHaveText(NAME)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
