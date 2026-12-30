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
import { editorText, selectLine } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

async function withApp(
  factor: string,
  run: (page: Page, app: ElectronApplication) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      env: { ...appEnv(join(dir, 'test.db')), NOTEDROP_AGENT_DELAY_FACTOR: factor },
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

const FIRST = 'tendrian q ver esto\ncon dos líneas'
const SECOND = 'Resumir este texto. Con otra oración'
const BODY = ['Arriba', FIRST, SECOND, 'Libre'].join('\n\n')

const body = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
const line = (page: Page, text: string): Locator =>
  page.locator('.cm-line').filter({ hasText: text })
const locks = (page: Page): Locator => page.getByRole('img', { name: 'Párrafo bloqueado' })
const working = (page: Page): Locator => page.getByRole('group', { name: 'Pedido en curso' })
const review = (page: Page): Locator => page.getByRole('group', { name: 'Pedido para revisar' })
const bar = (page: Page): Locator => page.getByRole('status', { name: 'En curso' })
const item = (page: Page, title: string): Locator =>
  page.locator('section ul > li', { hasText: title })
const plus = (page: Page): Locator =>
  page.getByRole('button', { name: 'Pedir algo sobre este párrafo' })
const text = (page: Page): Promise<string> => editorText(body(page))

const saved = async (page: Page): Promise<string | undefined> =>
  (await page.evaluate(() => window.api.notes.list())).find((n) => n.title === 'Bloqueos')?.body

const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())

/** A note open in the editor with a request on each of its two middle paragraphs. */
async function addNote(page: Page): Promise<void> {
  await page.evaluate(
    async ([content, first, second]) => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Bloqueos', body: content })
      await window.api.requests.create(note.id, 3, first, 'Corregí la ortografía')
      await window.api.requests.create(note.id, 6, second, 'Resumí esto')
    },
    [BODY, FIRST, SECOND]
  )
  await page.reload()
  await expect(page.locator('[data-request-row]')).toHaveCount(2)
}

async function send(page: Page): Promise<void> {
  await page.locator('main').getByRole('button', { name: 'Enviar todo' }).click()
  await expect(locks(page)).toHaveCount(2)
}

/** Fires a clipboard event on the editor without touching the clipboard of the system. */
function clipboardEvent(page: Page, type: 'cut' | 'paste', content = ''): Promise<string> {
  return body(page).evaluate(
    (element, [eventType, data]) => {
      const clipboardData = new DataTransfer()
      if (data) clipboardData.setData('text/plain', data)
      element.dispatchEvent(
        new ClipboardEvent(eventType, { clipboardData, bubbles: true, cancelable: true })
      )
      return clipboardData.getData('text/plain')
    },
    [type, content]
  )
}

test('al enviar, cada párrafo con pedido queda bloqueado y se lee qué pasa', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await send(page)

    await expect(page.locator('[data-request-row]')).toHaveCount(0)
    await expect(page.locator('.cm-locked-line')).toHaveText([...FIRST.split('\n'), SECOND])
    await expect(page.locator('.cm-locked-line').first()).toHaveCSS('color', 'rgb(131, 148, 149)')
    await expect(working(page)).toHaveText([
      /^Corregí la ortografíacorrigiendo, \d+ s$/,
      /^Resumí estoresumiendo, \d+ s$/
    ])
    await expect(working(page).first().locator('[data-robot]')).toHaveAttribute(
      'data-robot',
      'blink'
    )
    await expect(working(page).last().locator('[data-robot]')).toHaveAttribute(
      'data-robot',
      'working'
    )
    await expect(working(page).first()).toHaveText(/corrigiendo, [1-9]\d* s$/)
    await expect(bar(page)).toHaveText('2 agentes trabajandoPodés seguir comentando otros párrafos')
    await expect(item(page, 'Bloqueos')).toContainText('2 trabajando')

    // The padlock is in the margin, level with its paragraph, and the row right under it
    const lock = (await locks(page).first().boundingBox())!
    const first = (await line(page, 'tendrian').boundingBox())!
    const last = (await line(page, 'con dos líneas').boundingBox())!
    const row = (await working(page).first().boundingBox())!
    const next = (await line(page, SECOND).boundingBox())!
    expect(lock.x + lock.width).toBeLessThan(first.x + 14)
    expect(Math.abs(lock.y - first.y - 4)).toBeLessThan(2)
    expect(row.y).toBeGreaterThanOrEqual(last.y + last.height)
    expect(row.y + row.height).toBeLessThanOrEqual(next.y)

    // Another paragraph can still be asked about
    await selectLine(line(page, 'Libre'))
    await plus(page).click()
    await page.locator('[data-request-box] input').fill('Proponé ideas')
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-request-row]')).toHaveCount(1)
    await expect(bar(page)).toContainText('2 agentes trabajando')
    await expect(page.locator('main').getByRole('button', { name: 'Enviar todo' })).toBeVisible()
    await expect(item(page, 'Bloqueos')).toContainText('2 trabajando')

    // A locked paragraph has no "+"
    await selectLine(line(page, SECOND))
    await expect(plus(page)).toHaveCount(0)
  })
})

test('no se puede escribir, pegar, borrar ni deshacer dentro de un bloqueado', async () => {
  await withApp('100', async (page, app) => {
    await addNote(page)
    // Something to undo, written before sending
    await line(page, 'Libre').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' y más')
    await send(page)
    const sent = `${BODY} y más`

    await line(page, SECOND).click()
    await page.keyboard.type('xyz')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Delete')
    await page.keyboard.insertText('á é')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.imeSetComposition', { text: '´', selectionStart: 1, selectionEnd: 1 })
    await cdp.send('Input.insertText', { text: 'ó' })
    await clipboardEvent(page, 'paste', 'pegado')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.type('z')
    await expect.poll(() => text(page)).toBe(sent)

    // Cutting copies it, but leaves it there
    await page.keyboard.press('Home')
    await page.keyboard.press('Shift+End')
    expect(await clipboardEvent(page, 'cut')).toBe(SECOND)
    expect(await text(page)).toBe(sent)

    await page.keyboard.press('ControlOrMeta+z')
    await page.keyboard.press('ControlOrMeta+Shift+Z')
    await page.keyboard.press('ControlOrMeta+u')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.undo())
    await body(page).evaluate((element) => {
      element.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'historyUndo',
          bubbles: true,
          cancelable: true
        })
      )
    })
    expect(await text(page)).toBe(sent)
    await expect(locks(page)).toHaveCount(2)
    await expect.poll(() => saved(page)).toBe(sent)

    // Stopped, everything can be changed and undone again
    await page.evaluate(() => window.api.requests.stopAll())
    await expect(locks(page)).toHaveCount(0)
    await expect(page.locator('[data-lock-row]')).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
    await expect(page.locator('[data-request-row]')).toHaveCount(2)
    await line(page, SECOND).click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect.poll(() => text(page)).toContain(`${SECOND}!`)
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => text(page)).toBe(sent)
  })
})

test('seleccionar todo conserva los bloqueados y lo de arriba se edita normal', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await send(page)

    await line(page, 'Arriba').click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await expect.poll(() => text(page)).toBe(`${FIRST}\n\n${SECOND}`)
    await expect(locks(page)).toHaveCount(2)

    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Nuevo comienzo')
    const written = `Nuevo comienzo\n\n${FIRST}\n\n${SECOND}`
    await expect.poll(() => text(page)).toBe(written)
    await expect(locks(page)).toHaveCount(2)
    await expect(page.locator('.cm-locked-line')).toHaveCount(3)

    // Writing above moves them along, and only their line is saved
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Otro')
    const moved = `Nuevo comienzo\n\nOtro\n\n${FIRST}\n\n${SECOND}`
    await expect.poll(() => saved(page)).toBe(moved)
    await expect
      .poll(async () => (await requests(page)).map((r) => [r.line, r.original, r.status]))
      .toEqual([
        [5, FIRST, 'working'],
        [8, SECOND, 'working']
      ])

    // Leaving the note and coming back keeps them locked
    await page.locator('section ul > li').nth(1).click()
    await expect(locks(page)).toHaveCount(0)
    await item(page, 'Bloqueos').click()
    await expect(locks(page)).toHaveCount(2)
    await expect(working(page)).toHaveCount(2)
    await line(page, SECOND).click()
    await page.keyboard.type('x')
    expect(await text(page)).toBe(moved)

    // In the trash they stay locked
    await page.getByRole('button', { name: 'Mover a la papelera' }).click()
    await page
      .locator('aside')
      .getByRole('button', { name: /^Papelera/ })
      .click()
    await item(page, 'Bloqueos').click()
    await expect(locks(page)).toHaveCount(2)
    await line(page, SECOND).click()
    await page.keyboard.type('x')
    expect(await text(page)).toBe(moved)
  })
})

test('para revisar sigue bloqueado, sin barra y con su aviso en la lista', async () => {
  await withApp('0.1', async (page) => {
    await addNote(page)
    await send(page)

    await expect(review(page)).toHaveText([
      /^Corregí la ortografíalisto para revisar/,
      /^Resumí estolisto para revisar/
    ])
    await expect(review(page).first().locator('[data-robot]')).toHaveCount(0)
    await expect(working(page)).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
    await expect(item(page, 'Bloqueos')).toContainText('2 para revisar')
    await expect(locks(page)).toHaveCount(2)

    await line(page, SECOND).click()
    await page.keyboard.type('x')
    await page.keyboard.press('ControlOrMeta+z')
    expect(await text(page)).toBe(BODY)

    await page.reload()
    await item(page, 'Bloqueos').click()
    await expect(locks(page)).toHaveCount(2)
    await expect(review(page)).toHaveCount(2)
  })
})

test('la caja de Editar abierta se cierra cuando el pedido se envía', async () => {
  await withApp('100', async (page) => {
    await addNote(page)
    await page.getByRole('button', { name: 'Editar' }).first().click()
    await expect(page.locator('[data-request-box]')).toHaveCount(1)

    await page.evaluate(() => window.api.requests.sendAll())

    await expect(page.locator('[data-request-box]')).toHaveCount(0)
    await expect(working(page)).toHaveCount(2)
  })
})

test('debajo de una lista bloqueada al final de la nota se puede seguir escribiendo', async () => {
  await withApp('100', async (page) => {
    await page.evaluate(async () => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Bloqueos', body: '- uno\n- dos' })
      await window.api.requests.create(note.id, 1, '- uno\n- dos', 'Pasalo a una checklist')
      await window.api.requests.sendAll()
    })
    await page.reload()
    await item(page, 'Bloqueos').click()
    await expect(locks(page)).toHaveCount(1)

    await line(page, 'dos').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Aparte')

    await expect.poll(() => saved(page)).toBe('- uno\n- dos\n\nAparte')
    await expect(locks(page)).toHaveCount(1)
    await expect(page.locator('.cm-locked-line')).toHaveText(['- uno', '- dos'])
  })
})
