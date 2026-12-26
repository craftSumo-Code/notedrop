import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { TEXT_START, editorText } from './editor-text'
import { appEnv } from './env'

let dir: string
let app: ElectronApplication | undefined
let page: Page

test.beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
  page = await app.firstWindow()
  await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
  await page.getByRole('textbox', { name: 'Texto de la nota', exact: true }).click()
})

test.afterEach(async () => {
  await app?.close()
  app = undefined
  rmSync(dir, { recursive: true, force: true })
})

const undo = (): Promise<void> => page.keyboard.press('ControlOrMeta+z')
const redo = (): Promise<void> => page.keyboard.press('ControlOrMeta+Shift+Z')

test('deshacer y rehacer después de continuar una lista recorren cada paso', async () => {
  const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
  await page.keyboard.type('- uno')
  await page.keyboard.press('Enter')
  await page.keyboard.type('d')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect.poll(() => editorText(body)).toBe('- uno\n- d\n')

  await undo()
  await expect.poll(() => editorText(body)).toBe('- uno\n- d\n- ')
  await undo()
  await expect.poll(() => editorText(body)).toBe('- uno\n- d')
  await undo()
  await expect.poll(() => editorText(body)).toBe('- uno\n- ')
  await undo()
  await expect.poll(() => editorText(body)).toBe('- uno')

  await redo()
  await redo()
  await expect.poll(() => editorText(body)).toBe('- uno\n- d')
})

test('deshacer una lista renumerada deja el cursor donde estaba', async () => {
  const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
  await body.fill('1. a\n2. b')
  await page.keyboard.press(TEXT_START)
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect.poll(() => editorText(body)).toBe('1. a\n2. \n3. b')

  await undo()
  await expect.poll(() => editorText(body)).toBe('1. a\n2. b')
  await page.keyboard.type('x')
  await expect.poll(() => editorText(body)).toBe('1. ax\n2. b')
})

test('deshacer un comando "/" devuelve lo que se había escrito', async () => {
  const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
  await page.keyboard.type('hola /tarea')
  await page.keyboard.press('Enter')
  await expect.poll(() => editorText(body)).toBe('hola - [ ] ')

  await undo()
  await expect.poll(() => editorText(body)).toBe('hola /tarea')
  await page.keyboard.press('Escape')
  await page.keyboard.type('s')
  await expect.poll(() => editorText(body)).toBe('hola /tareas')
})
