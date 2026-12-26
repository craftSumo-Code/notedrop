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

const NOTE = 'Checklist de deploy'

type Locators = {
  sidebarItem: (name: string) => Locator
  allNotes: Locator
  favorites: Locator
  trash: Locator
  items: Locator
  firstNote: Locator
  listTitle: Locator
  noteInList: (title: string) => Locator
  title: Locator
  noNote: Locator
  newNote: Locator
  star: Locator
  moveToTrash: Locator
  restore: Locator
  emptyTrash: Locator
  confirmEmpty: Locator
  cancelEmpty: Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')

  return {
    sidebarItem: (name) => nav.getByRole('button', { name, exact: true }),
    allNotes: nav.getByRole('button', { name: /^Todas las notas/ }),
    favorites: nav.getByRole('button', { name: /^Favoritas/ }),
    trash: nav.getByRole('button', { name: /^Papelera/ }),
    items: page.locator('section ul > li'),
    firstNote: page.locator('section ul > li button').first(),
    listTitle: page.locator('section h2'),
    noteInList: (title) => section.getByRole('button', { name: new RegExp(`^${title}`) }),
    title: page.getByRole('textbox', { name: 'Título', exact: true }),
    noNote: page.getByText('Elegí una nota'),
    newNote: page.getByRole('button', { name: 'Nueva nota', exact: true }),
    star: page.getByRole('button', { name: 'Favorita', exact: true }),
    moveToTrash: page.getByRole('button', { name: 'Mover a la papelera', exact: true }),
    restore: page.getByRole('button', { name: 'Restaurar', exact: true }),
    emptyTrash: page.getByRole('button', { name: 'Vaciar papelera', exact: true }),
    confirmEmpty: section.getByRole('button', { name: 'Borrar', exact: true }),
    cancelEmpty: section.getByRole('button', { name: 'Cancelar', exact: true })
  }
}

test('favorita, papelera, restaurar y vaciar', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    let ui = locators(page)

    await expect(ui.items).toHaveCount(4)

    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await expect(ui.star).toHaveAttribute('aria-pressed', 'false')
    await ui.star.click()
    await expect(ui.star).toHaveAttribute('aria-pressed', 'true')
    await expect(ui.firstNote).toContainText(NOTE)

    await ui.favorites.click()
    await expect(ui.favorites).toHaveAttribute('data-selected', 'true')
    await expect(ui.listTitle).toHaveText('Favoritas')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText(NOTE)
    await expect(ui.firstNote).toHaveAttribute('data-selected', 'true')

    await ui.newNote.click()
    await expect(ui.items).toHaveCount(2)
    await expect(ui.title).toHaveValue('')
    await expect(ui.star).toHaveAttribute('aria-pressed', 'true')

    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await ui.star.click()
    await expect(ui.items).toHaveCount(1)
    await expect(ui.noNote).toBeVisible()

    await ui.allNotes.click()
    await expect(ui.items).toHaveCount(5)
    await ui.noteInList(NOTE).click()
    await expect(ui.title).toHaveValue(NOTE)
    await ui.moveToTrash.click()
    await expect(ui.items).toHaveCount(4)
    await expect(ui.noteInList(NOTE)).toHaveCount(0)
    await expect(ui.noNote).toBeVisible()

    await ui.sidebarItem('Trabajo').click()
    await expect(ui.items).toHaveCount(0)
    await ui.sidebarItem('Inbox').click()
    await expect(ui.items).toHaveCount(1)
    await expect(ui.noteInList(NOTE)).toHaveCount(0)

    await ui.trash.click()
    await expect(ui.listTitle).toHaveText('Papelera')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText(NOTE)
    await expect(ui.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(ui.newNote).toHaveCount(0)
    await expect(ui.moveToTrash).toHaveCount(0)

    await ui.restore.click()
    await expect(ui.items).toHaveCount(0)
    await expect(ui.noNote).toBeVisible()

    await ui.allNotes.click()
    await expect(ui.items).toHaveCount(5)
    await expect(ui.firstNote).toContainText(NOTE)
    await expect(ui.title).toHaveValue(NOTE)
    await ui.moveToTrash.click()
    await expect(ui.items).toHaveCount(4)

    await ui.trash.click()
    await expect(ui.items).toHaveCount(1)
    await ui.emptyTrash.click()
    await expect(ui.confirmEmpty).toBeVisible()
    await ui.cancelEmpty.click()
    await expect(ui.confirmEmpty).toHaveCount(0)
    await expect(ui.items).toHaveCount(1)

    await ui.emptyTrash.click()
    await ui.confirmEmpty.click()
    await expect(ui.items).toHaveCount(0)
    await expect(ui.noNote).toBeVisible()

    await ui.allNotes.click()
    await expect(ui.items).toHaveCount(4)
    await expect(ui.newNote).toBeVisible()

    await app.close()
    app = undefined

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.noteInList(NOTE)).toHaveCount(0)
    await ui.trash.click()
    await expect(ui.items).toHaveCount(0)
    await ui.favorites.click()
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText('Sin título')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
