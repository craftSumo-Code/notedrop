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

const TAG = 'urgente'
const NOTE = 'Checklist de deploy'

type Locators = {
  sidebarItem: (name: string) => Locator
  allNotes: Locator
  newTag: Locator
  tagName: Locator
  items: Locator
  firstNote: Locator
  listTitle: Locator
  noteInList: (title: string) => Locator
  title: Locator
  tagMenuButton: Locator
  removeTag: (name: string) => Locator
  menuItem: (name: string) => Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')

  return {
    sidebarItem: (name) => nav.getByRole('button', { name, exact: true }),
    allNotes: nav.getByRole('button', { name: /^Todas las notas/ }),
    newTag: page.getByTitle('Nueva etiqueta'),
    tagName: page.getByRole('textbox', { name: 'Nombre de la etiqueta', exact: true }),
    items: page.locator('section ul > li'),
    firstNote: page.locator('section ul > li button').first(),
    listTitle: page.locator('section h2'),
    noteInList: (title) => section.getByRole('button', { name: new RegExp(`^${title}`) }),
    title: page.getByRole('textbox', { name: 'Título', exact: true }),
    tagMenuButton: page.getByRole('button', { name: '+ etiqueta', exact: true }),
    removeTag: (name) => page.getByRole('button', { name: `Quitar ${name}`, exact: true }),
    menuItem: (name) => page.getByRole('menuitem', { name, exact: true })
  }
}

test('crea una etiqueta, etiqueta una nota, filtra y la quita', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    let ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.allNotes).toHaveAttribute('data-selected', 'true')

    await ui.newTag.click()
    await expect(ui.tagName).toBeVisible()
    await ui.tagName.fill(TAG)
    await ui.tagName.press('Enter')
    await expect(ui.sidebarItem(TAG)).toBeVisible()
    await expect(ui.tagName).toHaveCount(0)
    await expect(ui.items).toHaveCount(4)

    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await expect(ui.removeTag(TAG)).toHaveCount(0)
    await ui.tagMenuButton.click()
    await ui.menuItem(TAG).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(ui.removeTag(TAG)).toBeVisible()
    await expect(ui.firstNote).toContainText(NOTE)

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    ui = locators(page)

    await ui.sidebarItem(TAG).click()
    await expect(ui.sidebarItem(TAG)).toHaveAttribute('data-selected', 'true')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText(NOTE)
    await expect(ui.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(ui.listTitle).toHaveText(TAG)
    await expect(ui.removeTag(TAG)).toBeVisible()

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(ui.items).toHaveCount(2)
    await expect(ui.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(ui.title).toHaveValue('')
    await expect(ui.removeTag(TAG)).toBeVisible()

    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await ui.removeTag(TAG).click()
    await expect(ui.items).toHaveCount(1)
    await expect(page.getByText('Elegí una nota')).toBeVisible()

    await ui.allNotes.click()
    await expect(ui.items).toHaveCount(5)
    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await expect(ui.removeTag(TAG)).toHaveCount(0)
    await expect(ui.tagMenuButton).toBeEnabled()

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    ui = locators(page)

    await ui.sidebarItem(TAG).click()
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText('Sin título')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
