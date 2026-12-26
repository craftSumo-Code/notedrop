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
import type { AgentRequest, Api } from '../src/shared/types'
import { editorText } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api; innerWidth: number }

async function withApp(
  run: (page: Page, app: ElectronApplication) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      // Slow enough for what is sent to stay working during the whole test
      env: { ...appEnv(join(dir, 'test.db')), NOTEDROP_AGENT_DELAY_FACTOR: '100' },
      colorScheme: 'dark'
    })
    const page = await app.firstWindow()
    await expect(page.locator('section ul > li').first()).toBeVisible()
    await run(page, app)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const FIRST = 'Primer párrafo\ncon dos líneas'
const BODY = `${FIRST}\n\nSegundo\n\nTercero`

/** Three drafts in a note of a nested notebook and one in another note, edited before it. */
async function seed(page: Page): Promise<void> {
  await page.evaluate(
    async ([body, first]) => {
      const later = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 20))
      const work = await window.api.notebooks.create('Oficina')
      const clients = await window.api.notebooks.create('Cuentas', work.id)

      const other = await window.api.notes.create(work.id)
      await window.api.notes.update(other.id, { title: 'Migración', body: 'Pasos a seguir' })
      await window.api.requests.create(other.id, 1, 'Pasos a seguir', 'Pasalo a una checklist')
      await later()

      const note = await window.api.notes.create(clients.id)
      await window.api.notes.update(note.id, { title: 'Buscador', body })
      // Asked from the bottom up: the list orders them by line
      await window.api.requests.create(note.id, 6, 'Tercero', 'Proponé tres criterios')
      await window.api.requests.create(note.id, 4, 'Segundo', 'Corregí la ortografía')
      await window.api.requests.create(note.id, 1, first, 'Resumí esto')
    },
    [BODY, FIRST]
  )
  await page.reload()
  await expect(page.locator('section ul > li').first()).toBeVisible()
}

const main = (page: Page): Locator => page.locator('main')
const button = (scope: Page | Locator, name: string): Locator =>
  scope.getByRole('button', { name, exact: true })
const robotButton = (page: Page): Locator =>
  page.locator('aside').getByRole('button', { name: /^Agentes/ })
const agentsSidebar = (page: Page): Locator => page.getByRole('region', { name: 'Agentes' })
const option = (page: Page, name: string): Locator =>
  agentsSidebar(page).getByRole('button', { name: new RegExp(`^${name}`) })
const count = (page: Page, view: string): Locator =>
  agentsSidebar(page).locator(`[data-count="${view}"]`)
const panelTitle = (page: Page): Locator => main(page).getByRole('heading', { level: 2 })
const listTitle = (page: Page): Locator => page.locator('section h2')
const noteTitle = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Título', exact: true })
const body = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
const sendAll = (page: Page): Locator => button(main(page), 'Enviar todo')
const viewDrafts = (page: Page): Locator => button(main(page), 'Ver borradores')
const bar = (page: Page): Locator => page.getByRole('region', { name: 'Pedidos', exact: true })
const group = (page: Page, title: string): Locator =>
  main(page).getByRole('listitem', { name: title, exact: true })
const rows = (scope: Locator): Locator => scope.locator('ul > li > button')
const field = (page: Page): Locator =>
  page.getByRole('textbox', { name: '¿Qué hacemos con este párrafo?', exact: true })
const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())

test('agrupa por nota, pliega, muestra el párrafo y deja editar y quitar', async () => {
  test.setTimeout(60_000)
  await withApp(async (page) => {
    await seed(page)
    await robotButton(page).click()

    await expect(panelTitle(page)).toHaveText('Borradores')
    await expect(main(page).locator('header')).toContainText('4 pedidos en 2 notas')
    await expect(sendAll(page)).toBeVisible()
    await expect(main(page).locator('h3')).toHaveText(['Buscador', 'Migración'])

    const search = group(page, 'Buscador')
    const migration = group(page, 'Migración')
    await expect(search).toContainText('Oficina › Cuentas')
    await expect(migration).toContainText('Oficina')
    await expect(migration).not.toContainText('Cuentas')
    await expect(rows(search)).toHaveText([
      'ResumidorResumí estoLínea 1',
      'CorrectorCorregí la ortografíaLínea 4',
      'IdeasProponé tres criteriosLínea 6'
    ])
    await expect(rows(migration)).toHaveText(['OrganizadorPasalo a una checklistLínea 1'])
    await expect(rows(search).locator('[data-robot="still"]')).toHaveCount(3)

    // The line goes down from the note and curves into its last request
    const guides = search.locator('[data-guide]')
    await expect(guides).toHaveCount(3)
    await expect(guides.last()).toHaveAttribute('data-guide', 'elbow')
    await expect(guides.last()).toHaveCSS('width', '12px')
    await expect(guides.last()).toHaveCSS('height', '20px')
    await expect(guides.last()).toHaveCSS('border-bottom-left-radius', '9px')
    await expect(guides.last()).toHaveCSS('border-left-color', 'rgb(29, 85, 99)')
    await expect(guides.first()).toHaveCSS('width', '1px')
    await expect(guides.first()).toHaveCSS('background-color', 'rgb(29, 85, 99)')
    await expect(migration.locator('[data-guide]')).toHaveAttribute('data-guide', 'elbow')
    const elbow = (await guides.last().boundingBox())!
    const lastRow = (await rows(search).last().boundingBox())!
    expect(elbow.y + elbow.height).toBeCloseTo(lastRow.y + lastRow.height / 2, 0)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(guides.first()).toHaveCSS('background-color', 'rgb(143, 170, 169)')
    await page.emulateMedia({ colorScheme: 'dark' })

    // Folding with the caret, or anywhere in the header but the name
    await button(search, 'Plegar Buscador').click()
    await expect(rows(search)).toHaveCount(0)
    await expect(rows(migration)).toHaveCount(1)
    await expect(panelTitle(page)).toHaveText('Borradores')
    await button(search, 'Desplegar Buscador').click()
    await expect(rows(search)).toHaveCount(3)
    await search.getByText('Oficina › Cuentas').click({ force: true })
    await expect(rows(search)).toHaveCount(0)
    await button(search, 'Desplegar Buscador').press('Enter')
    await expect(rows(search)).toHaveCount(3)

    // A row unfolds the whole paragraph, with its line breaks
    const first = rows(search).first()
    await expect(first).toHaveAttribute('aria-expanded', 'false')
    await expect(button(search, 'Editar')).toHaveCount(0)
    await first.click()
    await expect(first).toHaveAttribute('aria-expanded', 'true')
    await expect(search.locator('p')).toHaveText(FIRST, { useInnerText: true })
    await expect(button(search, 'Editar')).toHaveCSS('color', 'rgb(91, 169, 225)')

    await button(search, 'Editar').click()
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue('Resumí esto')
    await field(page).fill('descartado')
    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveCount(0)
    await expect(button(search, 'Editar')).toBeFocused()
    await expect(first).toContainText('Resumí esto')

    await button(search, 'Editar').click()
    await field(page).fill('   ')
    await expect(button(search, 'Guardar')).toBeDisabled()
    await field(page).fill('descartado')
    await button(search, 'Cancelar').click()
    await expect(first).toContainText('Resumí esto')

    // Saving picks the agent again
    await button(search, 'Editar').click()
    await field(page).fill('Corregí la puntuación')
    await page.keyboard.press('Enter')
    await expect(field(page)).toHaveCount(0)
    await expect(first).toHaveText('CorrectorCorregí la puntuaciónLínea 1')
    await button(search, 'Editar').click()
    await field(page).fill('Pasalo a una checklist')
    await button(search, 'Guardar').click()
    await expect(first).toHaveText('OrganizadorPasalo a una checklistLínea 1')
    const edited = (await requests(page)).find((r) => r.original === FIRST)
    expect(edited).toMatchObject({
      prompt: 'Pasalo a una checklist',
      agentName: 'Organizador',
      line: 1,
      status: 'draft'
    })

    // Removing, without a confirmation, down to nothing
    await button(search, 'Quitar').click()
    await expect(rows(search)).toHaveCount(2)
    await expect(main(page).locator('header')).toContainText('3 pedidos en 2 notas')
    await expect(count(page, 'drafts')).toHaveText('3')
    await expect(robotButton(page)).toHaveText('3')

    await rows(migration).click()
    await button(migration, 'Quitar').click()
    await expect(migration).toHaveCount(0)
    await expect(main(page).locator('header')).toContainText('2 pedidos en 1 nota')

    await rows(search).first().click()
    await button(search, 'Quitar').click()
    await expect(main(page).locator('header')).toContainText('1 pedido en 1 nota')
    await rows(search).click()
    await button(search, 'Quitar').click()

    await expect(main(page).locator('p')).toHaveText('No hay pedidos aquí todavía')
    await expect(sendAll(page)).toHaveCount(0)
    await expect(main(page).locator('header')).not.toContainText('pedido')
    expect(await requests(page)).toEqual([])
  })
})

test('el nombre abre la nota como un solo paso y las de la papelera no se listan', async () => {
  test.setTimeout(60_000)
  await withApp(async (page) => {
    await seed(page)
    const start = await noteTitle(page).inputValue()
    await robotButton(page).click()

    await button(group(page, 'Migración'), 'Migración').click()
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(noteTitle(page)).toHaveValue('Migración')
    await expect(listTitle(page)).toHaveText('Oficina')

    await button(page, 'Atrás').click()
    await expect(panelTitle(page)).toHaveText('Borradores')
    await expect(rows(group(page, 'Migración'))).toHaveCount(1)
    await button(page, 'Adelante').click()
    await expect(noteTitle(page)).toHaveValue('Migración')
    await button(page, 'Atrás').click()
    await button(page, 'Atrás').click()
    await expect(noteTitle(page)).toHaveValue(start)

    // Without drafts out of the trash there is nothing to send
    await page.evaluate(async () => {
      const ids = new Set((await window.api.requests.list()).map((r) => r.noteId))
      for (const id of ids) await window.api.notes.trash(id)
    })
    await page.reload()
    await robotButton(page).click()
    await expect(panelTitle(page)).toHaveText('Borradores')
    await expect(main(page).locator('p')).toHaveText('No hay pedidos aquí todavía')
    await expect(sendAll(page)).toHaveCount(0)
  })
})

test('Enviar todo desde la lista envía los de todas las notas y pasa a En curso', async () => {
  test.setTimeout(60_000)
  await withApp(async (page) => {
    await seed(page)
    await robotButton(page).click()
    await sendAll(page).click()

    await expect(panelTitle(page)).toHaveText('En curso')
    await expect(option(page, 'En curso')).toHaveAttribute('aria-current', 'page')
    await expect(count(page, 'working')).toHaveText('4')
    await expect(count(page, 'drafts')).toHaveText('0')
    await expect(sendAll(page)).toHaveCount(0)
    expect((await requests(page)).map((r) => r.status)).toEqual(Array(4).fill('working'))

    await option(page, 'Borradores').click()
    await expect(main(page).locator('p')).toHaveText('No hay pedidos aquí todavía')
    await expect(sendAll(page)).toHaveCount(0)
  })
})

test('la barra lleva a Borradores, y Enviar todo guarda antes y se queda en la nota', async () => {
  test.setTimeout(60_000)
  await withApp(async (page) => {
    await seed(page)
    await robotButton(page).click()
    await button(group(page, 'Buscador'), 'Buscador').click()
    await expect(bar(page)).toHaveText('4 pedidos en borrador3 en esta nota, 1 en otra')

    await viewDrafts(page).click()
    await expect(panelTitle(page)).toHaveText('Borradores')
    await expect(main(page).locator('header')).toContainText('4 pedidos en 2 notas')
    await button(page, 'Atrás').click()
    await expect(noteTitle(page)).toHaveValue('Buscador')

    // Sent right after writing, before the autosave
    await page.locator('.cm-line').filter({ hasText: 'Tercero' }).click()
    await page.keyboard.press('End')
    await page.keyboard.type(' ampliado')
    await sendAll(page).click()

    await expect(bar(page)).toHaveCount(0)
    await expect(sendAll(page)).toHaveCount(0)
    await expect(viewDrafts(page)).toHaveCount(0)
    await expect(noteTitle(page)).toHaveValue('Buscador')
    await expect(agentsSidebar(page)).toHaveCount(0)
    await expect(page.locator('.cm-draft-line')).toHaveCount(0)
    await expect(page.getByRole('group', { name: /^Pedido \d+ en borrador$/ })).toHaveCount(0)
    expect(await editorText(body(page))).toBe(`${BODY} ampliado`)

    const sent = await requests(page)
    expect(sent.map((r) => r.status)).toEqual(Array(4).fill('working'))
    expect(sent.find((r) => r.line === 6)?.original).toBe('Tercero ampliado')
  })
})

test('en una ventana angosta la barra no encima los botones con el texto', async () => {
  test.setTimeout(60_000)
  await withApp(async (page, app) => {
    await seed(page)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 700))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(1000)
    await robotButton(page).click()
    await button(group(page, 'Buscador'), 'Buscador').click()

    const area = (await bar(page).boundingBox())!
    const texts = await bar(page).locator('span').all()
    for (const action of [viewDrafts(page), sendAll(page)]) {
      const box = (await action.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(area.y)
      expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height)
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width)
      for (const text of texts) {
        const other = (await text.boundingBox())!
        expect(other.x + other.width).toBeLessThanOrEqual(box.x)
      }
    }
  })
})
