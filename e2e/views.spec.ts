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

const BODY = '# Título\n\n- uno\n- dos\n\n[sitio](https://example.com)'

type Locators = {
  items: Locator
  view: (name: string) => Locator
  preview: Locator
  heading: Locator
  title: Locator
  body: Locator
  newNote: Locator
}

function locators(page: Page): Locators {
  const preview = page.getByRole('region', { name: 'Vista previa', exact: true })

  return {
    items: page.locator('section ul > li'),
    view: (name) => page.locator('main').getByRole('button', { name, exact: true }),
    preview,
    heading: preview.getByRole('heading', { level: 1 }),
    title: page.getByRole('textbox', { name: 'Título', exact: true }),
    body: page.getByRole('textbox', { name: 'Texto de la nota', exact: true }),
    newNote: page.getByRole('button', { name: 'Nueva nota', exact: true })
  }
}

test('vista previa y dividido muestran el Markdown renderizado', async () => {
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
    await expect(ui.view('Editor')).toHaveAttribute('data-selected', 'true')
    await expect(ui.body).toBeVisible()
    await expect(ui.preview).toHaveCount(0)

    await ui.view('Dividido').click()
    await expect(ui.view('Dividido')).toHaveAttribute('data-selected', 'true')
    await expect(ui.body).toBeVisible()
    await expect(ui.preview).toContainText('Pasos para crear el proyecto')
    await expect(ui.heading).toHaveCount(0)

    await ui.newNote.click()
    await expect(ui.items).toHaveCount(5)
    await expect(ui.title).toHaveValue('')
    await expect(ui.view('Dividido')).toHaveAttribute('data-selected', 'true')
    await expect(ui.preview).toBeEmpty()

    await ui.body.fill(BODY)
    await expect(ui.heading).toHaveText('Título')
    await expect(ui.preview.getByRole('listitem')).toHaveCount(2)
    const link = ui.preview.getByRole('link', { name: 'sitio', exact: true })
    await expect(link).toHaveAttribute('target', '_blank')

    await ui.view('Vista previa').click()
    await expect(ui.body).toHaveCount(0)
    await expect(ui.heading).toHaveText('Título')

    await ui.view('Editor').click()
    await expect(ui.preview).toHaveCount(0)
    await expect.poll(() => editorText(ui.body)).toBe(BODY)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
