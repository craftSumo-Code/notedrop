import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Locator } from '@playwright/test'
import type { Api } from '../src/shared/types'
import { appEnv } from './env'

const NOTE = 'Checklist de deploy'
const ROOT_NOTE = 'Setup de Electron con Vite'
const LONG_NAME = 'Documentación de arquitectura y decisiones técnicas del equipo de plataforma'

declare const window: { api: Api }

function box(locator: Locator): Promise<{ client: number; scroll: number; overflow: string }> {
  return locator.evaluate((el) => ({
    client: el.clientWidth,
    scroll: el.scrollWidth,
    overflow: getComputedStyle(el).textOverflow
  }))
}

test('cada nota muestra la ruta de su notebook y la actualiza al moverlo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const section = page.locator('section')
    const noteInList = (title: string): Locator =>
      section.getByRole('button', { name: new RegExp(`^${title}`) })
    const path = (title: string): Locator => noteInList(title).locator('span.-order-1 > span')

    await expect(path(NOTE)).toHaveText('Trabajo')

    await page.evaluate(
      async ({ title, longName }) => {
        const books = await window.api.notebooks.list()
        const work = books.find((nb) => nb.name === 'Trabajo')!
        const clients = await window.api.notebooks.create('Clientes', work.id)
        const deploys = await window.api.notebooks.create('Deploys', clients.id)
        const long = await window.api.notebooks.create(longName, deploys.id)
        const note = (await window.api.notes.list()).find((n) => n.title === title)!
        await window.api.notes.move(note.id, deploys.id)
        const created = await window.api.notes.create(long.id)
        await window.api.notes.update(created.id, { title: 'Nota profunda', body: '' })
      },
      { title: NOTE, longName: LONG_NAME }
    )
    await page.reload()

    await expect(path(NOTE)).toHaveText('Trabajo / Clientes / Deploys')
    await expect(path(ROOT_NOTE)).toHaveText('Proyectos')

    const deep = path('Nota profunda')
    await expect(deep).toHaveText(`Trabajo / Clientes / Deploys / ${LONG_NAME}`)
    const truncated = await box(deep)
    expect(truncated.scroll).toBeGreaterThan(truncated.client)
    expect(truncated.overflow).toBe('ellipsis')
    const row = await box(noteInList('Nota profunda'))
    expect(row.scroll).toBe(row.client)
    const deepHeight = (await noteInList('Nota profunda').locator('span.-order-1').boundingBox())!
    const rootHeight = (await noteInList(ROOT_NOTE).locator('span.-order-1').boundingBox())!
    expect(deepHeight.height).toBe(rootHeight.height)

    const nav = page.locator('nav')
    await nav.getByRole('button', { name: 'Abrir Trabajo', exact: true }).click()
    await nav.getByRole('button', { name: 'Clientes', exact: true }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Mover notebook…' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('Personal', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Mover', exact: true }).click()
    await expect(dialog).toHaveCount(0)

    await expect(path(NOTE)).toHaveText('Personal / Clientes / Deploys')
    await expect(path('Nota profunda')).toHaveText(`Personal / Clientes / Deploys / ${LONG_NAME}`)

    await nav.getByRole('button', { name: 'Abrir Clientes', exact: true }).click()
    await nav.getByRole('button', { name: 'Deploys', exact: true }).click()
    await expect(page.locator('section h2')).toHaveText('Deploys')
    await expect(path(NOTE)).toHaveText('Personal / Clientes / Deploys')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
