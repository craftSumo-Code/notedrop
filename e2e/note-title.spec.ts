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

let dir: string
let app: ElectronApplication
let page: Page
let items: Locator
let title: Locator
let body: Locator

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
  items = page.locator('section ul > li')
  title = page.getByRole('textbox', { name: 'Título', exact: true })
  body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
  await expect(items).toHaveCount(4)
})

test.afterEach(async () => {
  await app?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('una nota nueva deja escribir el título sin hacer clic, y Enter pasa al texto', async () => {
  await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
  await expect(title).toBeFocused()
  // Con el foco en el botón, cada espacio creaba otra nota
  await page.keyboard.type('Lista de compras')
  await page.keyboard.press('Enter')
  await expect(body).toBeFocused()
  await page.keyboard.type('Pan')

  await expect(title).toHaveValue('Lista de compras')
  await expect.poll(() => editorText(body)).toBe('Pan')
  await expect(items).toHaveCount(5)
})

test('Mod+N desde el título de otra nota pasa al título de la nueva', async () => {
  await title.click()
  await page.keyboard.press('ControlOrMeta+n')
  await expect(items).toHaveCount(5)
  await expect(title).toHaveValue('')
  await expect(title).toBeFocused()

  // Solo al crearla: al volver a abrirla desde la lista no se lleva el foco
  await items.nth(1).getByRole('button').click()
  await items.first().getByRole('button').click()
  await expect(title).toHaveValue('')
  await expect(title).not.toBeFocused()
})

test('cambiar el título con un filtro puesto no cierra la nota', async () => {
  const search = page.getByRole('textbox', { name: 'Buscar notas', exact: true })
  await search.fill('deploy')
  await expect(items).toHaveCount(1)
  await items.first().getByRole('button').click()
  await title.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Pasos para publicar')

  await expect(title).toHaveValue('Pasos para publicar')
  await expect(title).toBeFocused()

  // Al buscar otra cosa, el filtro vuelve a valer para todas
  await search.fill('zzz')
  await expect(items).toHaveCount(0)
})

test('duplicar una nota que ya no coincide con el filtro abre la copia', async () => {
  await page.getByRole('textbox', { name: 'Buscar notas', exact: true }).fill('deploy')
  await items.first().getByRole('button').click()
  await title.fill('Pasos')
  await page.getByRole('button', { name: 'Más acciones', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Duplicar', exact: true }).click()

  await expect(title).toHaveValue('Pasos (copia)')
  await expect(items).toHaveCount(5)
})

// En macOS, un clic en una zona que arrastra la ventana no llega a la página. Las pruebas no pueden
// hacer ese clic de verdad, así que miran que ninguna zona, visible o no, tape el título
test('nada que arrastre la ventana tapa el título', async () => {
  const covering = await title.evaluate((input) => {
    const box = input.getBoundingClientRect()
    return [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => getComputedStyle(el).getPropertyValue('-webkit-app-region') === 'drag')
      .filter((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return left < box.right && right > box.left && top < box.bottom && bottom > box.top
      })
      .map((el) => el.dataset.tooltip ?? el.tagName)
  })
  expect(covering).toEqual([])
})
