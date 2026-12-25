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
declare const window: { api: Api }

type Session = { page: Page; body: Locator }

/** Opens the app on a new note that holds `text`, with the caret at its end. */
async function withNote(text: string, run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({
      args: ['.'],
      env: appEnv(join(dir, 'test.db')),
      colorScheme: 'dark'
    })
    const page = await app.firstWindow()
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect.poll(() => editorText(body)).toBe('')
    await body.click()
    if (text) {
      await body.fill(text)
      await body.press('ControlOrMeta+ArrowDown')
    }
    await run({ page, body })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const TEXT = [
  '## Plan',
  '',
  'El buscador tiene que encontrar notas por título',
  'y también por contenido.',
  '',
  '```js',
  'const a = 1',
  '',
  'const b = 2',
  '```',
  '',
  'Última línea sin salto'
].join('\n')

const SEARCH = 'El buscador tiene que encontrar notas por título\ny también por contenido.'
const CODE = '```js\nconst a = 1\n\nconst b = 2\n```'

const plus = (page: Page): Locator =>
  page.getByRole('button', { name: 'Pedir algo sobre este párrafo', exact: true })
const field = (page: Page): Locator =>
  page.getByRole('textbox', { name: '¿Qué hacemos con este párrafo?', exact: true })
const addButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Agregar', exact: true })
const cancelButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Cancelar', exact: true })
const highlighted = (page: Page): Locator => page.locator('.cm-request-line')
const line = (page: Page, text: string): Locator =>
  page.locator('.cm-line').filter({ hasText: text }).first()
const title = (page: Page): Locator => page.getByRole('textbox', { name: 'Título', exact: true })
const robotButton = (page: Page): Locator =>
  page.locator('aside').getByRole('button', { name: /^Agentes/ })
const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())

/** The "+" sits in the margin, beside the first line of its paragraph. */
async function expectPlusBeside(page: Page, first: Locator): Promise<void> {
  await expect(plus(page)).toHaveCount(1)
  await expect
    .poll(async () => {
      const button = (await plus(page).boundingBox())!
      const target = (await first.boundingBox())!
      return Math.abs(button.y + button.height / 2 - (target.y + 10.5))
    })
    .toBeLessThanOrEqual(9)

  const button = (await plus(page).boundingBox())!
  const scroller = (await page.locator('.cm-scroller').boundingBox())!
  const content = (await page.locator('.cm-content').boundingBox())!
  expect(button.x).toBeGreaterThanOrEqual(scroller.x)
  expect(button.y).toBeGreaterThanOrEqual(scroller.y)
  expect(button.x + button.width).toBeLessThan(content.x - 14)
}

test('el + aparece en el párrafo del mouse y, si no, en el del cursor', async () => {
  await withNote(TEXT, async ({ page, body }) => {
    await expectPlusBeside(page, line(page, 'Última línea'))

    await line(page, 'también por contenido').hover()
    await expectPlusBeside(page, line(page, 'El buscador'))

    await line(page, '## Plan').hover()
    await expectPlusBeside(page, line(page, '## Plan'))

    // A blank line inside the fence belongs to the code paragraph
    await body.locator('.cm-line').nth(7).hover()
    await expectPlusBeside(page, line(page, '```js'))

    // The pointer can travel from the text to the "+" without losing it
    await line(page, 'El buscador').hover({ position: { x: 4, y: 10 } })
    await plus(page).hover()
    await expectPlusBeside(page, line(page, 'El buscador'))

    await title(page).hover()
    await expectPlusBeside(page, line(page, 'Última línea'))

    // A blank line between paragraphs has none
    await page.keyboard.press('ArrowUp')
    await expect(plus(page)).toHaveCount(0)
    await body.press('ControlOrMeta+ArrowUp')
    await expectPlusBeside(page, line(page, '## Plan'))

    await title(page).click()
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'El buscador').hover()
    await expect(plus(page)).toHaveCount(1)
    await title(page).hover()
    await expect(plus(page)).toHaveCount(0)
  })
})

test('el + abre la caja y Enter deja el pedido en borrador sin tocar el texto', async () => {
  await withNote(TEXT, async ({ page, body }) => {
    await expect(robotButton(page)).toHaveAccessibleName('Agentes')
    await line(page, 'también por contenido').hover()
    await plus(page).click()

    await expect(field(page)).toBeFocused()
    await expect(page.getByText('¿Qué hacemos con este párrafo?')).toBeVisible()
    await expect(page.getByText('Queda en borrador, todavía no se envía.')).toBeVisible()
    await expect(page.locator('[data-request-box] svg[data-robot]')).toHaveCount(1)
    await expect(highlighted(page)).toHaveText([
      'El buscador tiene que encontrar notas por título',
      'y también por contenido.'
    ])
    await expect(plus(page)).toHaveCount(1)

    const paragraph = (await highlighted(page).last().boundingBox())!
    const box = (await page.locator('[data-request-box] form').boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(paragraph.y + paragraph.height)
    expect((await field(page).boundingBox())!.height).toBe(40)

    await expect(addButton(page)).toBeDisabled()
    await page.keyboard.press('Enter')
    await page.keyboard.type('   ')
    await expect(addButton(page)).toBeDisabled()
    await page.keyboard.press('Enter')
    await expect(field(page)).toHaveValue('   ')

    await field(page).fill('Resumí esto')
    await expect(addButton(page)).toBeEnabled()
    await page.keyboard.press('Enter')

    await expect(field(page)).toHaveCount(0)
    await expect(highlighted(page)).toHaveCount(0)
    await expect(body).toBeFocused()
    await expect(robotButton(page)).toHaveAccessibleName('Agentes: 1 en borrador')
    await expect(robotButton(page)).toHaveText('1')
    expect(await requests(page)).toMatchObject([
      { line: 3, original: SEARCH, prompt: 'Resumí esto', status: 'draft' }
    ])
    expect(await editorText(body)).toBe(TEXT)

    await line(page, 'El buscador').hover()
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'El buscador').click()
    await expect(body).toBeFocused()
    await expect(plus(page)).toHaveCount(0)

    // Code with blank lines and the last line without a final newline
    await body.locator('.cm-line').nth(7).hover()
    await plus(page).click()
    await expect(highlighted(page)).toHaveCount(5)
    await field(page).fill('Explicá el código')
    await addButton(page).click()
    await expect(robotButton(page)).toHaveText('2')

    await line(page, 'Última línea').hover()
    await plus(page).click()
    await field(page).fill('Corregí')
    await addButton(page).click()
    await expect(robotButton(page)).toHaveText('3')

    expect((await requests(page)).map(({ line, original }) => [line, original])).toEqual([
      [3, SEARCH],
      [6, CODE],
      [12, 'Última línea sin salto']
    ])
    expect(await editorText(body)).toBe(TEXT)

    // T6 makes the mark follow the paragraph, so changing it keeps its request and offers no "+"
    await line(page, 'Última línea').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' final')
    await expect(plus(page)).toHaveCount(0)
  })
})

test('Escape, Cancelar y tocar afuera cierran la caja sin guardar', async () => {
  const text = 'primero\n\n- uno\n- dos'
  await withNote(text, async ({ page, body }) => {
    const openOn = async (paragraph: string): Promise<void> => {
      await line(page, paragraph).hover()
      await plus(page).click()
      await expect(field(page)).toBeFocused()
      await expect(field(page)).toHaveValue('')
      await field(page).fill('algo')
    }
    const expectClosed = async (): Promise<void> => {
      await expect(field(page)).toHaveCount(0)
      await expect(highlighted(page)).toHaveCount(0)
    }

    await openOn('- dos')
    await page.keyboard.press('Escape')
    await expectClosed()
    await expect(body).toBeFocused()

    await openOn('- dos')
    await cancelButton(page).click()
    await expectClosed()
    await expect(body).toBeFocused()

    await openOn('- dos')
    await title(page).click()
    await expectClosed()
    await expect(title(page)).toBeFocused()

    await openOn('- dos')
    await line(page, 'primero').click()
    await expectClosed()
    await expect(body).toBeFocused()

    // Presses on the box itself keep it open and focused
    await openOn('primero')
    await page.getByText('Queda en borrador, todavía no se envía.').click()
    await expect(field(page)).toBeFocused()
    await plus(page).hover()
    await plus(page).click()
    await expect(field(page)).toHaveValue('algo')

    // Another "+" moves the box to its paragraph
    await line(page, '- uno').hover()
    await expect(plus(page)).toHaveCount(1)
    await plus(page).click()
    await expect(field(page)).toHaveCount(1)
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue('')
    await expect(highlighted(page)).toHaveText(['- uno', '- dos'])

    expect(await requests(page)).toEqual([])
    expect(await editorText(body)).toBe(text)
  })
})

test('cambiar de vista o de nota cierra la caja, y Dividido funciona igual', async () => {
  await withNote(TEXT, async ({ page, body }) => {
    const preview = page.getByRole('region', { name: 'Vista previa', exact: true })
    const view = (name: string): Locator => page.getByRole('button', { name, exact: true })
    const open = async (): Promise<void> => {
      await line(page, 'El buscador').hover()
      await plus(page).click()
      await expect(field(page)).toBeFocused()
    }

    await open()
    await view('Dividido').click()
    await expect(field(page)).toHaveCount(0)

    const before = await preview.innerHTML()
    await open()
    await expect(highlighted(page)).toHaveCount(2)
    await expect(preview.locator('input, button')).toHaveCount(0)
    expect(await preview.innerHTML()).toBe(before)
    const scroller = page.locator('.cm-scroller')
    expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    const form = (await page.locator('[data-request-box] form').boundingBox())!
    const column = (await scroller.boundingBox())!
    expect(form.x + form.width).toBeLessThanOrEqual(column.x + column.width)
    await field(page).fill('Resumí')
    await page.keyboard.press('Enter')
    await expect(robotButton(page)).toHaveText('1')
    expect(await preview.innerHTML()).toBe(before)

    await view('Editor').click()
    await line(page, 'Última línea').hover()
    await plus(page).click()
    await view('Vista previa').click()
    await view('Editor').click()
    await expect(field(page)).toHaveCount(0)

    await line(page, 'Última línea').hover()
    await plus(page).click()
    await page.locator('section ul > li button').nth(1).click()
    await expect(field(page)).toHaveCount(0)
    await expect(body).not.toContainText('El buscador')
  })
})

test('en una nota de la papelera no hay +, y al restaurarla vuelve', async () => {
  await withNote(TEXT, async ({ page }) => {
    await line(page, 'El buscador').hover()
    await plus(page).click()
    await field(page).fill('algo')

    await page.getByRole('button', { name: 'Mover a la papelera', exact: true }).click()
    await expect(field(page)).toHaveCount(0)
    await page.locator('aside').getByRole('button', { name: 'Papelera' }).click()
    await expect(line(page, 'El buscador')).toBeVisible()
    await line(page, 'El buscador').hover()
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'Última línea').click()
    await expect(plus(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Restaurar', exact: true }).first().click()
    await page.locator('aside').getByRole('button', { name: 'Todas las notas' }).click()
    await line(page, 'El buscador').hover()
    await expect(plus(page)).toHaveCount(1)
  })
})

test('si no se puede guardar, la caja queda abierta con el texto y avisa', async () => {
  await withNote(TEXT, async ({ page }) => {
    await line(page, 'El buscador').hover()
    await plus(page).click()
    await field(page).fill('Resumí esto')

    // Sent to the trash behind the screen's back: main rejects the request
    await expect
      .poll(() =>
        page.evaluate(async () => (await window.api.notes.list()).some((n) => n.body !== ''))
      )
      .toBe(true)
    await page.evaluate(async () => {
      const [note] = await window.api.notes.list()
      await window.api.notes.trash(note.id)
    })
    await page.keyboard.press('Enter')

    await expect(page.getByRole('alert')).toHaveText(
      'No se pudo guardar el pedido. Tu texto sigue aquí.'
    )
    await expect(field(page)).toHaveValue('Resumí esto')
    await expect(addButton(page)).toBeEnabled()
    await expect(robotButton(page)).toHaveAccessibleName('Agentes')
    expect(await requests(page)).toEqual([])
  })
})

test('lo escrito en la caja no se pierde al scrollear lejos en una nota larga', async () => {
  const text = ['arriba', ...Array.from({ length: 300 }, (_, i) => `renglón ${i}`)].join('\n\n')
  await withNote(text, async ({ page }) => {
    // The caret stays at the end: the editor stops drawing what is far from it and from the view
    const scroller = page.locator('.cm-scroller')
    await expect(line(page, 'renglón 299')).toBeInViewport()
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(line(page, 'arriba')).toBeInViewport()
    await line(page, 'arriba').hover()
    await plus(page).click()
    await field(page).fill('no perder')

    await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect(line(page, 'renglón 299')).toBeVisible()
    await expect(field(page)).toHaveCount(0)
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(field(page)).toHaveValue('no perder')
    await expect(highlighted(page)).toHaveText(['arriba'])
  })
})

test('una nota vacía no tiene +', async () => {
  await withNote('', async ({ page, body }) => {
    await expect(body).toBeFocused()
    await body.hover()
    await expect(plus(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect(plus(page)).toHaveCount(0)
    await page.keyboard.type('algo')
    await expect(plus(page)).toHaveCount(1)
  })
})

test('el +, el resaltado y la caja se ven en oscuro y en claro', async () => {
  await withNote(TEXT, async ({ page }) => {
    const themes = {
      dark: {
        paragraph: 'rgb(6, 47, 75)',
        strong: 'rgb(223, 230, 230)',
        violet: 'rgb(90, 95, 184)',
        surface: 'rgb(0, 27, 34)',
        border: 'rgb(61, 67, 137)'
      },
      light: {
        paragraph: 'rgb(220, 235, 236)',
        strong: 'rgb(7, 54, 66)',
        violet: 'rgb(90, 95, 184)',
        surface: 'rgb(238, 232, 213)',
        border: 'rgb(201, 202, 238)'
      }
    }

    await line(page, 'El buscador').hover()
    await plus(page).click()
    await field(page).fill('algo')
    const first = highlighted(page).first()
    const form = page.locator('[data-request-box] form')

    await expect(first).toHaveCSS('padding', '6px 14px 0px')
    await expect(first).toHaveCSS('border-radius', '8px 8px 0px 0px')
    for (const theme of ['dark', 'light'] as const) {
      const expected = themes[theme]
      await page.emulateMedia({ colorScheme: theme })
      await expect(first).toHaveCSS('background-color', expected.paragraph)
      await expect(first).toHaveCSS('color', expected.strong)
      await expect(plus(page)).toHaveCSS('background-color', expected.violet)
      await expect(plus(page)).toHaveCSS('color', 'rgb(255, 255, 255)')
      await expect(form).toHaveCSS('background-color', expected.surface)
      await expect(form).toHaveCSS('border-top-color', expected.border)
      await expect(addButton(page)).toHaveCSS('background-color', expected.violet)
    }
  })
})
