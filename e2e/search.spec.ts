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
  search: Locator
  items: Locator
  firstNote: Locator
  listTitle: Locator
  noteInList: (title: string) => Locator
  title: Locator
  noNote: Locator
  newNote: Locator
}

function locators(page: Page): Locators {
  const nav = page.locator('nav')
  const section = page.locator('section')

  return {
    sidebarItem: (name) => nav.getByRole('button', { name, exact: true }),
    search: page.getByRole('textbox', { name: 'Buscar notas', exact: true }),
    items: page.locator('section ul > li'),
    firstNote: page.locator('section ul > li button').first(),
    listTitle: page.locator('section h2'),
    noteInList: (title) => section.getByRole('button', { name: new RegExp(`^${title}`) }),
    title: page.getByRole('textbox', { name: 'Título', exact: true }),
    noNote: page.getByText('Elegí una nota'),
    newNote: page.getByRole('button', { name: 'Nueva nota', exact: true })
  }
}

test('busca por título y texto dentro de la vista elegida', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const ui = locators(page)

    await expect(ui.items).toHaveCount(4)
    await expect(ui.title).toHaveValue('Setup de Electron con Vite')

    await ui.search.fill('BUSQUEDA')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText('Ideas para la búsqueda')
    await expect(ui.listTitle).toHaveText('Todas las notas')
    await expect(ui.noNote).toBeVisible()

    await ui.search.fill('crdt')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText('Lecturas pendientes')
    await ui.firstNote.click()
    await expect(ui.title).toHaveValue('Lecturas pendientes')

    await ui.search.fill('zzz')
    await expect(ui.items).toHaveCount(0)
    await expect(ui.noNote).toBeVisible()

    await ui.search.fill('')
    await expect(ui.items).toHaveCount(4)
    await expect(ui.title).toHaveValue('Lecturas pendientes')

    await ui.search.fill('con')
    await expect(ui.items).toHaveCount(3)
    await expect(ui.noteInList('Checklist de deploy')).toHaveCount(0)

    await ui.sidebarItem('Personal').click()
    await expect(ui.search).toHaveValue('')
    await expect(ui.items).toHaveCount(1)

    await ui.search.fill('setup')
    await expect(ui.items).toHaveCount(0)
    await ui.search.fill('con')
    await expect(ui.items).toHaveCount(1)
    await expect(ui.firstNote).toContainText('Lecturas pendientes')

    await ui.newNote.click()
    await expect(ui.search).toHaveValue('')
    await expect(ui.items).toHaveCount(2)
    await expect(ui.firstNote).toHaveAttribute('data-selected', 'true')
    await expect(ui.title).toHaveValue('')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
