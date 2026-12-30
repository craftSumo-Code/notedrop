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
import { TEXT_END, TEXT_START, editorText, selectLine } from './editor-text'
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
      await body.press(TEXT_END)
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

/** The "+" is beside the selected line, between its number and its text, without covering them. */
async function expectPlusBeside(page: Page, selected: Locator): Promise<void> {
  await expect(plus(page)).toHaveCount(1)
  await expect
    .poll(async () => {
      const button = (await plus(page).boundingBox())!
      const target = (await selected.boundingBox())!
      return Math.abs(button.y + button.height / 2 - (target.y + target.height / 2))
    })
    .toBeLessThanOrEqual(1.5)

  const button = (await plus(page).boundingBox())!
  const gutters = (await page.locator('.cm-gutters').boundingBox())!
  const content = (await page.locator('.cm-content').boundingBox())!
  expect(button.x).toBeGreaterThanOrEqual(gutters.x + gutters.width)
  expect(button.x + button.width).toBeLessThanOrEqual(content.x)
}

test('el + aparece solo al seleccionar texto', async () => {
  await withNote(TEXT, async ({ page, body }) => {
    // Neither the caret nor the mouse are enough
    await expect(body).toBeFocused()
    await line(page, 'El buscador').hover()
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'El buscador').click()
    await expect(plus(page)).toHaveCount(0)

    // With the keyboard, only part of a line
    await page.keyboard.press('Home')
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight')
    await expectPlusBeside(page, line(page, 'El buscador'))
    await page.keyboard.press('ArrowRight')
    await expect(plus(page)).toHaveCount(0)

    // With the mouse, once it is released
    const { x, y } = (await line(page, 'Última línea').boundingBox())!
    await page.mouse.move(x + 2, y + 10)
    await page.mouse.down()
    await page.mouse.move(x + 60, y + 10, { steps: 5 })
    await expect.poll(() => page.evaluate(() => String(getSelection()).length)).toBeGreaterThan(3)
    await expect(plus(page)).toHaveCount(0)
    await page.mouse.up()
    await expectPlusBeside(page, line(page, 'Última línea'))

    // It can be hit a bit outside of what shows
    const shown = (await plus(page).boundingBox())!
    await page.mouse.click(shown.x - 4, shown.y - 2)
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('Escape')

    await selectLine(line(page, '## Plan'))
    await expectPlusBeside(page, line(page, '## Plan'))

    // A selection without text has none
    await line(page, '## Plan').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Shift+ArrowDown')
    await expect.poll(() => page.evaluate(() => getSelection()?.isCollapsed)).toBe(false)
    await expect(plus(page)).toHaveCount(0)

    await selectLine(line(page, 'El buscador'))
    await expect(plus(page)).toHaveCount(1)
    await title(page).click()
    await expect(plus(page)).toHaveCount(0)
  })
})

test('el texto empieza cerca de los números y deja lugar solo cuando hay un pedido', async () => {
  await withNote(TEXT, async ({ page }) => {
    const gap = async (): Promise<number> => {
      const gutters = (await page.locator('.cm-gutters').boundingBox())!
      return (await page.locator('.cm-content').boundingBox())!.x - (gutters.x + gutters.width)
    }
    expect(await gap()).toBe(20)

    await selectLine(line(page, 'El buscador'))
    await plus(page).click()
    await field(page).fill('Resumí')
    await page.keyboard.press('Enter')
    await expect.poll(gap).toBe(52)

    await page.getByRole('button', { name: 'Quitar', exact: true }).click()
    await expect.poll(gap).toBe(20)
  })
})

test('el + abre la caja y Enter deja el pedido en borrador sin tocar el texto', async () => {
  await withNote(TEXT, async ({ page, body }) => {
    await expect(robotButton(page)).toHaveAccessibleName('Agentes')
    await selectLine(line(page, 'también por contenido'))
    await plus(page).click()

    await expect(field(page)).toBeFocused()
    await expect(page.getByText('¿Qué hacemos con este párrafo?')).toBeVisible()
    await expect(page.getByText('Queda en borrador, todavía no se envía.')).toBeVisible()
    await expect(page.locator('[data-request-box] svg[data-robot]')).toHaveCount(1)
    await expect(highlighted(page)).toHaveText([
      'El buscador tiene que encontrar notas por título',
      'y también por contenido.'
    ])
    await expect(plus(page)).toHaveCount(0)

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

    await selectLine(line(page, 'El buscador'))
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'El buscador').click()
    await expect(body).toBeFocused()
    await expect(plus(page)).toHaveCount(0)

    // Code with blank lines and the last line without a final newline
    await selectLine(line(page, 'const b'))
    await plus(page).click()
    await expect(highlighted(page)).toHaveCount(5)
    await field(page).fill('Explicá el código')
    await addButton(page).click()
    await expect(robotButton(page)).toHaveText('2')

    await selectLine(line(page, 'Última línea'))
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
      await selectLine(line(page, paragraph))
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
    await expect(field(page)).toHaveValue('algo')

    // Selecting in another paragraph closes it, and the "+" opens a new one there
    await selectLine(line(page, '- uno'))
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
      await selectLine(line(page, 'El buscador'))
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
    await selectLine(line(page, 'Última línea'))
    await plus(page).click()
    await view('Vista previa').click()
    await view('Editor').click()
    await expect(field(page)).toHaveCount(0)

    await selectLine(line(page, 'Última línea'))
    await plus(page).click()
    await page.locator('section ul > li button').nth(1).click()
    await expect(field(page)).toHaveCount(0)
    await expect(body).not.toContainText('El buscador')
  })
})

test('en una nota de la papelera no hay +, y al restaurarla vuelve', async () => {
  await withNote(TEXT, async ({ page }) => {
    await selectLine(line(page, 'El buscador'))
    await plus(page).click()
    await field(page).fill('algo')

    await page.getByRole('button', { name: 'Mover a la papelera', exact: true }).click()
    await expect(field(page)).toHaveCount(0)
    await page.locator('aside').getByRole('button', { name: 'Papelera' }).click()
    await expect(line(page, 'El buscador')).toBeVisible()
    await selectLine(line(page, 'El buscador'))
    await expect(plus(page)).toHaveCount(0)
    await line(page, 'Última línea').click()
    await expect(plus(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Restaurar', exact: true }).first().click()
    await page.locator('aside').getByRole('button', { name: 'Todas las notas' }).click()
    await selectLine(line(page, 'El buscador'))
    await expect(plus(page)).toHaveCount(1)
  })
})

test('si no se puede guardar, la caja queda abierta con el texto y avisa', async () => {
  await withNote(TEXT, async ({ page }) => {
    await selectLine(line(page, 'El buscador'))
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
    const scroller = page.locator('.cm-scroller')
    await expect(line(page, 'renglón 299')).toBeInViewport()
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(line(page, 'arriba')).toBeInViewport()
    await selectLine(line(page, 'arriba'))
    await plus(page).click()
    await field(page).fill('no perder')

    await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect(line(page, 'renglón 299')).toBeInViewport()
    await expect(field(page)).not.toBeInViewport()
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(field(page)).toHaveValue('no perder')
    await expect(highlighted(page)).toHaveText(['arriba'])
  })
})

test('al editar un pedido con el cursor lejos, lo escrito vuelve al scrollear', async () => {
  const text = ['arriba', ...Array.from({ length: 300 }, (_, i) => `renglón ${i}`)].join('\n\n')
  await withNote(text, async ({ page, body }) => {
    const scroller = page.locator('.cm-scroller')
    await body.press(TEXT_START)
    await selectLine(line(page, 'arriba'))
    await plus(page).click()
    await field(page).fill('Resumí')
    await page.keyboard.press('Enter')
    await expect(field(page)).toHaveCount(0)

    // The editor stops drawing what is far from the caret and from the view
    await body.press(TEXT_END)
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await page.getByRole('button', { name: 'Editar', exact: true }).click()
    await field(page).fill('no perder')
    await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect(field(page)).toHaveCount(0)
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(field(page)).toHaveValue('no perder')
  })
})

test('el + queda a la vista aunque la selección no entre en el editor', async () => {
  const paragraphs = Array.from({ length: 300 }, (_, i) => `renglón ${i}`).join('\n\n')
  await withNote(paragraphs, async ({ page, body }) => {
    const scroller = page.locator('.cm-scroller')
    const expectInSight = async (): Promise<void> => {
      await expect
        .poll(async () => {
          const button = await plus(page).boundingBox()
          const box = (await scroller.boundingBox())!
          return !!button && button.y >= box.y && button.y + button.height <= box.y + box.height + 1
        })
        .toBe(true)
    }
    await expect(line(page, 'renglón 299')).toBeInViewport()
    await page.keyboard.press('ControlOrMeta+a')
    await expectInSight()
    await scroller.evaluate((el) => el.scrollTo(0, 3000))
    await expectInSight()

    // Also when only the last pixels of a line are left at the top
    for (let top = 3001; top <= 3042; top++) {
      await scroller.evaluate(async (el, y) => {
        el.scrollTo(0, y)
        for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done))
      }, top)
      expect(await plus(page).count(), `scroll ${top}`).toBe(1)
    }

    // It asks about a paragraph in sight, not about the first of the note
    await plus(page).click()
    await expect(highlighted(page)).toBeInViewport()
    await page.keyboard.press('Escape')

    // A single paragraph taller than the editor
    await body.fill('palabra '.repeat(1500).trim())
    await page.keyboard.press('ControlOrMeta+a')
    await scroller.evaluate((el) => el.scrollTo(0, 600))
    await expectInSight()
  })
})

test('el + se va cuando lo seleccionado sale de la vista, sin perder el foco', async () => {
  await withNote('palabra '.repeat(1500).trim(), async ({ page, body }) => {
    const scroller = page.locator('.cm-scroller')
    await body.press(TEXT_START)
    await page.keyboard.press('Shift+ArrowRight')
    await expect(plus(page)).toHaveCount(1)
    await page.keyboard.press('Tab')
    await expect(plus(page)).toBeFocused()

    // The paragraph is still in sight, but not the letter
    await scroller.evaluate((el) => el.scrollTo(0, 300))
    await expect(plus(page)).toHaveCount(0)
    await expect(body).toBeFocused()
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expect(plus(page)).toHaveCount(1)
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
    await expect(plus(page)).toHaveCount(0)
    await page.keyboard.press('Shift+Home')
    await expect(plus(page)).toHaveCount(1)
  })
})

test('el +, el resaltado y la caja se ven en oscuro y en claro', async () => {
  await withNote(TEXT, async ({ page }) => {
    const themes = {
      dark: {
        muted: 'rgb(131, 148, 149)',
        paragraph: 'rgb(6, 47, 75)',
        strong: 'rgb(223, 230, 230)',
        violet: 'rgb(90, 95, 184)',
        surface: 'rgb(0, 27, 34)',
        border: 'rgb(61, 67, 137)'
      },
      light: {
        muted: 'rgb(85, 105, 112)',
        paragraph: 'rgb(220, 235, 236)',
        strong: 'rgb(7, 54, 66)',
        violet: 'rgb(90, 95, 184)',
        surface: 'rgb(238, 232, 213)',
        border: 'rgb(201, 202, 238)'
      }
    }

    await selectLine(line(page, 'El buscador'))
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
      await expect(form).toHaveCSS('background-color', expected.surface)
      await expect(form).toHaveCSS('border-top-color', expected.border)
      await expect(addButton(page)).toHaveCSS('background-color', expected.violet)
    }

    await cancelButton(page).click()
    for (const theme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await title(page).hover()
      await expect(plus(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(plus(page)).toHaveCSS('color', themes[theme].muted)
      await plus(page).hover()
      await expect(plus(page)).toHaveCSS('background-color', themes[theme].violet)
      await expect(plus(page)).toHaveCSS('color', 'rgb(255, 255, 255)')
    }
  })
})
