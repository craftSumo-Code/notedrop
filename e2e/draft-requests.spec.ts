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

type Session = { page: () => Page; reopen: () => Promise<void> }

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined
  let page: Page
  const open = async (): Promise<void> => {
    app = await _electron.launch({
      args: ['.'],
      env: appEnv(join(dir, 'test.db')),
      colorScheme: 'dark'
    })
    page = await app.firstWindow()
  }

  try {
    await open()
    await run({
      page: () => page,
      reopen: async () => {
        await app!.close()
        await open()
      }
    })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const body = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
const button = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true })
const plus = (page: Page): Locator => button(page, 'Pedir algo sobre este párrafo')
const field = (page: Page): Locator =>
  page.getByRole('textbox', { name: '¿Qué hacemos con este párrafo?', exact: true })
const rows = (page: Page): Locator => page.getByRole('group', { name: /^Pedido \d+ en borrador$/ })
const bar = (page: Page): Locator => page.getByRole('region', { name: 'Pedidos', exact: true })
const line = (page: Page, text: string): Locator =>
  page.locator('.cm-line').filter({ hasText: text }).first()
const listItem = (page: Page, title: string): Locator =>
  page.locator('section ul > li button').filter({ hasText: title })
const robotButton = (page: Page): Locator =>
  page.locator('aside').getByRole('button', { name: /^Agentes/ })
const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())

/** What is saved of each request, in the order of the note. */
async function saved(page: Page): Promise<[string, number, string][]> {
  return (await requests(page))
    .map((r): [string, number, string] => [r.prompt, r.line, r.original])
    .sort((a, b) => a[1] - b[1])
}

/** Each numbered line of the editor, as [number, text]. */
const numbered = (page: Page): Promise<[string, string][]> =>
  page
    .locator('.cm-line[data-request-number]')
    .evaluateAll((lines) =>
      lines.map((l): [string, string] => [
        l.getAttribute('data-request-number')!,
        l.textContent ?? ''
      ])
    )

const savedBody = (page: Page, title: string): Promise<string | undefined> =>
  page.evaluate(
    async (wanted) => (await window.api.notes.list()).find((n) => n.title === wanted)?.body,
    title
  )

async function newNote(page: Page, title: string, text: string): Promise<void> {
  await button(page, 'Nueva nota').click()
  await expect.poll(() => editorText(body(page))).toBe('')
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(title)
  await body(page).fill(text)
  await expect.poll(() => savedBody(page, title)).toBe(text)
}

async function ask(page: Page, paragraph: Locator, prompt: string): Promise<void> {
  const before = (await requests(page)).length
  await paragraph.hover()
  await plus(page).click()
  await field(page).fill(prompt)
  await page.keyboard.press('Enter')
  await expect(field(page)).toHaveCount(0)
  await expect.poll(async () => (await requests(page)).length).toBe(before + 1)
}

/** Deletes the text of a paragraph of one line, all at once. */
async function deleteLine(page: Page, text: string): Promise<void> {
  await line(page, text).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('Backspace')
}

const TEXT = 'Primer párrafo\n\nSegundo párrafo\ncon dos líneas\n\nTercero'
const SECOND = 'Segundo párrafo\ncon dos líneas'

test('dos borradores: se escribe arriba, se cierra y se abre, y las marcas siguen', async () => {
  await withApp(async ({ page, reopen }) => {
    await newNote(page(), 'Plan', TEXT)
    await ask(page(), line(page(), 'con dos líneas'), 'Corregí')
    await ask(page(), line(page(), 'Primer'), 'Resumí esto')

    const expectMarks = async (): Promise<void> => {
      await expect
        .poll(() => numbered(page()))
        .toEqual([
          ['1', 'Primer párrafo'],
          ['2', 'Segundo párrafo']
        ])
      await expect(rows(page())).toHaveText([
        'Resumí estoen borradorEditarQuitar',
        'Corregíen borradorEditarQuitar'
      ])
      await expect(page().locator('.cm-draft-line')).toHaveText([
        'Primer párrafo',
        'Segundo párrafo',
        'con dos líneas'
      ])
    }
    await expectMarks()
    await expect(plus(page())).toHaveCount(0)

    // Each row goes under its paragraph, and the number in the margin beside it
    const under = (await line(page(), 'con dos líneas').boundingBox())!
    const row = (await rows(page()).last().boundingBox())!
    expect(row.y).toBeGreaterThanOrEqual(under.y + under.height)

    await body(page()).press('ControlOrMeta+ArrowUp')
    await page().keyboard.type('Título nuevo')
    await page().keyboard.press('Enter')
    await page().keyboard.press('Enter')
    await page().keyboard.type('Otra intro')
    await page().keyboard.press('Enter')
    await page().keyboard.press('Enter')

    await expectMarks()
    expect(await editorText(body(page()))).toBe(`Título nuevo\n\nOtra intro\n\n${TEXT}`)
    const moved: [string, number, string][] = [
      ['Resumí esto', 5, 'Primer párrafo'],
      ['Corregí', 7, SECOND]
    ]
    await expect.poll(() => saved(page())).toEqual(moved)

    // Writing on inside a paragraph keeps its mark, and saves its new text
    await line(page(), 'Primer').click()
    await page().keyboard.press('End')
    await page().keyboard.type(' ampliado')
    await expect(line(page(), 'Primer')).toHaveAttribute('data-request-number', '1')
    await line(page(), 'Primer').hover()
    await expect(plus(page())).toHaveCount(0)
    const final: [string, number, string][] = [
      ['Resumí esto', 5, 'Primer párrafo ampliado'],
      moved[1]
    ]
    await expect.poll(() => saved(page())).toEqual(final)
    const text = await editorText(body(page()))
    expect(text).toBe(
      `Título nuevo\n\nOtra intro\n\n${TEXT.replace('párrafo', 'párrafo ampliado')}`
    )

    // Typing right below a row, and at the end of the last marked line, keeps the blank lines
    await line(page(), 'con dos líneas').click()
    await page().keyboard.press('End')
    await page().keyboard.type('!')
    await page().keyboard.press('Backspace')
    await page().keyboard.press('ArrowDown')
    await page().keyboard.type('x')
    await expect(line(page(), 'x')).toHaveText('x')
    await page().keyboard.press('Backspace')
    await expect.poll(() => editorText(body(page()))).toBe(text)
    await expect.poll(() => savedBody(page(), 'Plan')).toBe(text)

    await reopen()
    await expect
      .poll(() => numbered(page()))
      .toEqual([
        ['1', 'Primer párrafo ampliado'],
        ['2', 'Segundo párrafo']
      ])
    await expect(rows(page())).toHaveCount(2)
    expect(await editorText(body(page()))).toBe(text)
    expect(await saved(page())).toEqual(final)
  })
})

test('la barra y la lista cuentan; Editar cambia el pedido y Quitar lo saca', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Otra', 'Algo de otra nota')
    await ask(page(), line(page(), 'Algo'), 'Resumí')
    await expect(bar(page())).toHaveText('1 pedido en borrador1 en esta nota')

    await newNote(page(), 'Plan', TEXT)
    await expect(bar(page())).toHaveText('1 pedido en borrador1 en otra')
    await ask(page(), line(page(), 'Primer'), 'Resumí esto')
    await ask(page(), line(page(), 'Tercero'), 'Proponé ideas')
    await expect(bar(page())).toHaveText('3 pedidos en borrador2 en esta nota, 1 en otra')
    await expect(listItem(page(), 'Plan')).toContainText('2 en borrador')
    await expect(listItem(page(), 'Otra')).toContainText('1 en borrador')
    await expect(page().locator('section ul > li button svg[data-robot]')).toHaveCount(2)

    // The bar stays at the bottom, as wide as the editor
    const barBox = (await bar(page()).boundingBox())!
    const main = (await page().locator('main').boundingBox())!
    expect(barBox.width).toBe(main.width)
    expect(barBox.y + barBox.height).toBe(main.y + main.height)

    const first = rows(page()).first()
    await first.getByRole('button', { name: 'Editar', exact: true }).click()
    await expect(field(page())).toBeFocused()
    await expect(field(page())).toHaveValue('Resumí esto')
    await expect(page().getByText('Queda en borrador, todavía no se envía.')).toBeVisible()
    await expect(page().locator('.cm-request-line')).toHaveText(['Primer párrafo'])
    await expect(rows(page())).toHaveCount(1)

    await field(page()).fill('descartado')
    await page().keyboard.press('Escape')
    await expect(field(page())).toHaveCount(0)
    await expect(first).toContainText('Resumí esto')

    await first.getByRole('button', { name: 'Editar', exact: true }).click()
    await expect(field(page())).toHaveValue('Resumí esto')
    await field(page()).fill('Corregí la ortografía')
    await button(page(), 'Guardar').click()
    await expect(field(page())).toHaveCount(0)
    await expect(first).toContainText('Corregí la ortografía')
    await expect(body(page())).toBeFocused()
    const edited = (await requests(page())).find((r) => r.prompt === 'Corregí la ortografía')
    expect(edited).toMatchObject({ agentName: 'Corrector', line: 1, original: 'Primer párrafo' })

    await first.getByRole('button', { name: 'Quitar', exact: true }).click()
    await expect(rows(page())).toHaveCount(1)
    await expect.poll(() => numbered(page())).toEqual([['1', 'Tercero']])
    await expect(bar(page())).toHaveText('2 pedidos en borrador1 en esta nota, 1 en otra')
    await expect(listItem(page(), 'Plan')).toContainText('1 en borrador')
    await expect(robotButton(page())).toHaveText('2')
    await line(page(), 'Primer').hover()
    await expect(plus(page())).toHaveCount(1)

    await rows(page()).getByRole('button', { name: 'Quitar', exact: true }).click()
    await expect(rows(page())).toHaveCount(0)
    await expect(bar(page())).toHaveText('1 pedido en borrador1 en otra')
    await expect(listItem(page(), 'Plan')).not.toContainText('en borrador')
    expect(await editorText(body(page()))).toBe(TEXT)
  })
})

test('borrar el párrafo entero quita el pedido', async () => {
  await withApp(async ({ page, reopen }) => {
    await newNote(page(), 'Plan', TEXT)
    await ask(page(), line(page(), 'Primer'), 'Resumí esto')
    await ask(page(), line(page(), 'Tercero'), 'Proponé ideas')

    await deleteLine(page(), 'Tercero')
    await expect(rows(page())).toHaveCount(1)
    await expect.poll(() => saved(page())).toEqual([['Resumí esto', 1, 'Primer párrafo']])
    await expect(bar(page())).toHaveText('1 pedido en borrador1 en esta nota')
    await expect(robotButton(page())).toHaveText('1')

    // Writing over the whole paragraph is not deleting it
    await line(page(), 'Primer').click()
    await page().keyboard.press('End')
    await page().keyboard.press('Shift+Home')
    await page().keyboard.type('Reescrito')
    await expect(rows(page())).toHaveCount(1)
    expect(await editorText(body(page()))).toBe('Reescrito\n\nSegundo párrafo\ncon dos líneas\n\n')
    await expect.poll(() => saved(page())).toEqual([['Resumí esto', 1, 'Reescrito']])

    await reopen()
    await expect.poll(() => numbered(page())).toEqual([['1', 'Reescrito']])
  })
})

test('perder el párrafo por deshacer o cortar no quita el pedido', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Plan', 'Arriba\n\nPara mover')
    await ask(page(), line(page(), 'Para mover'), 'Resumí esto')

    await line(page(), 'Para mover').click()
    await page().keyboard.press('End')
    await page().keyboard.press('Shift+Home')
    await page().keyboard.press('ControlOrMeta+x')
    await expect(rows(page())).toHaveCount(0)
    await expect.poll(() => savedBody(page(), 'Plan')).toBe('Arriba\n\n')
    expect(await requests(page())).toHaveLength(1)

    await body(page()).press('ControlOrMeta+ArrowUp')
    await page().keyboard.press('Enter')
    await page().keyboard.press('Enter')
    await page().keyboard.press('ArrowUp')
    await page().keyboard.press('ArrowUp')
    await page().keyboard.press('ControlOrMeta+v')
    await expect.poll(() => numbered(page())).toEqual([['1', 'Para mover']])
    await expect.poll(() => saved(page())).toEqual([['Resumí esto', 1, 'Para mover']])

    // Undo takes the text back out and redo brings it, with its mark
    await newNote(page(), 'Deshacer', '')
    await page().keyboard.press('Tab')
    await body(page()).click()
    await page().keyboard.type('Escrito recién')
    await ask(page(), line(page(), 'Escrito'), 'Corregí')
    await line(page(), 'Escrito').click()
    await page().keyboard.press('ControlOrMeta+z')
    await expect.poll(() => savedBody(page(), 'Deshacer')).toBe('')
    expect(await requests(page())).toHaveLength(2)
    await expect(rows(page())).toHaveCount(0)
    await page().keyboard.press('ControlOrMeta+Shift+z')
    await expect.poll(() => numbered(page())).toEqual([['1', 'Escrito recién']])
  })
})

test('arrastrar o cortar y pegar el párrafo se lleva el pedido', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Plan', 'Uno\n\nDos\n\nTres\n\n')
    await ask(page(), line(page(), 'Dos'), 'Resumí esto')

    await line(page(), 'Dos').click()
    await page().keyboard.press('End')
    await page().keyboard.press('Shift+Home')
    // The mouse of Playwright doesn't drag the selected text, so the drag events are sent by hand
    const dataTransfer = await page().evaluateHandle('new DataTransfer()')
    const target = page().locator('.cm-line').last()
    const box = (await target.boundingBox())!
    await line(page(), 'Dos').dispatchEvent('dragstart', { dataTransfer })
    await target.dispatchEvent('drop', {
      dataTransfer,
      clientX: box.x + 2,
      clientY: box.y + box.height / 2
    })

    await expect.poll(() => editorText(body(page()))).toBe('Uno\n\n\n\nTres\n\nDos')
    await expect.poll(() => numbered(page())).toEqual([['1', 'Dos']])
    await expect(rows(page())).toHaveCount(1)
    await expect.poll(() => saved(page())).toEqual([['Resumí esto', 7, 'Dos']])

    // Cut, paste right against another paragraph and split them apart
    await line(page(), 'Dos').click()
    await page().keyboard.press('End')
    await page().keyboard.press('Shift+Home')
    await page().keyboard.press('ControlOrMeta+x')
    await expect(rows(page())).toHaveCount(0)
    await body(page()).press('ControlOrMeta+ArrowUp')
    await page().keyboard.press('ControlOrMeta+v')
    await page().keyboard.press('Enter')
    await page().keyboard.press('Enter')

    await expect.poll(() => editorText(body(page()))).toBe('Dos\n\nUno\n\n\n\nTres\n\n')
    await expect.poll(() => numbered(page())).toEqual([['1', 'Dos']])
    await expect(rows(page())).toHaveCount(1)
    await expect.poll(() => saved(page())).toEqual([['Resumí esto', 1, 'Dos']])
  })
})

test('cortar varios párrafos y pegarlos en el mismo lugar no mueve los pedidos', async () => {
  await withApp(async ({ page }) => {
    const text = 'Cero\n\nUno\n\nDos\n\nTres'
    await newNote(page(), 'Plan', text)
    await ask(page(), line(page(), 'Dos'), 'Resumí esto')
    await ask(page(), line(page(), 'Tres'), 'Corregí')

    const expectSame = async (): Promise<void> => {
      await expect.poll(() => editorText(body(page()))).toBe(text)
      await expect
        .poll(() => numbered(page()))
        .toEqual([
          ['1', 'Dos'],
          ['2', 'Tres']
        ])
      await expect
        .poll(() => saved(page()))
        .toEqual([
          ['Resumí esto', 5, 'Dos'],
          ['Corregí', 7, 'Tres']
        ])
    }

    // The whole note
    await body(page()).press('ControlOrMeta+a')
    await page().keyboard.press('ControlOrMeta+x')
    await expect(rows(page())).toHaveCount(0)
    await page().keyboard.press('ControlOrMeta+v')
    await expectSame()

    // From the paragraph before the marked one, leaving blank lines in its place
    await body(page()).press('ControlOrMeta+ArrowUp')
    await page().keyboard.press('ArrowDown')
    await page().keyboard.press('ArrowDown')
    await page().keyboard.press('Shift+ArrowDown')
    await page().keyboard.press('Shift+ArrowDown')
    await page().keyboard.press('Shift+End')
    await page().keyboard.press('ControlOrMeta+x')
    await expect.poll(() => editorText(body(page()))).toBe('Cero\n\n\n\nTres')
    await page().keyboard.press('ControlOrMeta+v')
    await expectSame()
  })
})

test('dos párrafos iguales: cada uno lleva su pedido y su marca', async () => {
  await withApp(async ({ page, reopen }) => {
    await newNote(page(), 'Plan', 'Repetido\n\nMedio\n\nRepetido')
    const last = page().locator('.cm-line').nth(4)
    await ask(page(), last, 'Resumí')
    await page().locator('.cm-line').first().hover()
    await expect(plus(page())).toHaveCount(1)
    await expect(page().locator('.cm-line').first()).not.toHaveAttribute('data-request-number')
    await expect(last).toHaveAttribute('data-request-number', '1')

    await reopen()
    await expect(page().locator('.cm-line').nth(4)).toHaveAttribute('data-request-number', '1')
    await ask(page(), page().locator('.cm-line').first(), 'Corregí')
    await expect
      .poll(() => numbered(page()))
      .toEqual([
        ['1', 'Repetido'],
        ['2', 'Repetido']
      ])
    await expect(rows(page())).toContainText(['Corregí', 'Resumí'])
  })
})

test('en la papelera no hay marcas ni barra, y en Vista previa no hay barra', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Plan', TEXT)
    await ask(page(), line(page(), 'Primer'), 'Resumí esto')

    await button(page(), 'Vista previa').click()
    await expect(bar(page())).toHaveCount(0)
    await button(page(), 'Editor').click()
    await expect(bar(page())).toBeVisible()
    await expect(rows(page())).toHaveCount(1)

    await button(page(), 'Mover a la papelera').click()
    await page().locator('aside').getByRole('button', { name: 'Papelera' }).click()
    await expect(line(page(), 'Primer')).toBeVisible()
    await expect(rows(page())).toHaveCount(0)
    await expect(page().locator('.cm-draft-line')).toHaveCount(0)
    await expect(bar(page())).toHaveCount(0)
    await expect(listItem(page(), 'Plan')).not.toContainText('en borrador')

    await button(page(), 'Restaurar').first().click()
    await page().locator('aside').getByRole('button', { name: 'Todas las notas' }).click()
    await listItem(page(), 'Plan').click()
    await expect(rows(page())).toHaveCount(1)
    await expect(bar(page())).toBeVisible()
  })
})

test('las marcas y la barra se ven en Dividido, en oscuro y en claro', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Plan', TEXT)
    await ask(page(), line(page(), 'Primer'), 'Resumí esto en una sola oración bien corta')

    await button(page(), 'Dividido').click()
    await expect(rows(page())).toHaveCount(1)
    await expect(bar(page())).toBeVisible()
    const scroller = page().locator('.cm-scroller')
    expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    const column = (await scroller.boundingBox())!
    const remove = (await rows(page()).getByRole('button', { name: 'Quitar' }).boundingBox())!
    expect(remove.x + remove.width).toBeLessThanOrEqual(column.x + column.width)
    const barBox = (await bar(page()).boundingBox())!
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(await page().evaluate('innerHeight'))

    const themes = {
      dark: {
        surface: 'rgb(0, 27, 34)',
        number: 'rgb(61, 67, 137)',
        bar: 'rgb(28, 33, 69)'
      },
      light: {
        surface: 'rgb(238, 232, 213)',
        number: 'rgb(201, 202, 238)',
        bar: 'rgb(221, 219, 238)'
      }
    }
    const marked = page().locator('.cm-draft-line')
    for (const theme of ['dark', 'light'] as const) {
      await page().emulateMedia({ colorScheme: theme })
      await expect(marked).toHaveCSS('background-color', themes[theme].surface)
      await expect(bar(page())).toHaveCSS('background-color', themes[theme].bar)
      await expect
        .poll(() => marked.evaluate((el) => getComputedStyle(el, '::before').backgroundColor))
        .toBe(themes[theme].number)
    }
  })
})

test('acentos compuestos junto a un pedido no pierden líneas ni mueven el cursor', async () => {
  await withApp(async ({ page }) => {
    await newNote(page(), 'Plan', 'uno\n\ndos\n\ntres')
    await ask(page(), line(page(), 'uno'), 'Resumí')
    await ask(page(), line(page(), 'dos'), 'Corregí')
    const ime = await page().context().newCDPSession(page())

    // On the blank line under the first row, where the accent joins it to the paragraphs around
    await line(page(), 'uno').click()
    await page().keyboard.press('End')
    await page().keyboard.press('ArrowDown')
    await ime.send('Input.imeSetComposition', { text: '´', selectionStart: 1, selectionEnd: 1 })
    await ime.send('Input.insertText', { text: 'á' })
    await page().keyboard.type('gil')

    await expect.poll(() => editorText(body(page()))).toBe('uno\nágil\ndos\n\ntres')
  })
})

test('en una nota larga cada renglón queda debajo de su párrafo al scrollear', async () => {
  const text = Array.from({ length: 150 }, (_, i) => `renglón ${i}`).join('\n\n')
  await withApp(async ({ page, reopen }) => {
    await newNote(page(), 'Larga', text)
    await page().evaluate(async () => {
      const note = (await window.api.notes.list()).find((n) => n.title === 'Larga')!
      await window.api.requests.create(note.id, 1, 'renglón 0', 'Resumí el primero')
      await window.api.requests.create(note.id, 241, 'renglón 120', 'Corregí el lejano')
    })
    await reopen()

    const scroller = page().locator('.cm-scroller')
    const expectUnder = async (paragraph: string, prompt: string): Promise<void> => {
      const target = page().getByText(paragraph, { exact: true })
      const row = rows(page()).filter({ hasText: prompt })
      await expect(target).toBeVisible()
      await expect
        .poll(async () => {
          const above = (await target.boundingBox())!
          const below = (await row.boundingBox())!
          return Math.abs(below.y - (above.y + above.height) - 2)
        })
        .toBeLessThanOrEqual(2)
    }

    await expectUnder('renglón 0', 'Resumí el primero')
    await expect
      .poll(async () => {
        await scroller.evaluate((el) => {
          const far = [...el.querySelectorAll('.cm-line')].find(
            (l) => l.textContent === 'renglón 120'
          )
          if (far) far.scrollIntoView({ block: 'center' })
          else el.scrollTop += 600
        })
        return page().getByText('renglón 120', { exact: true }).isVisible()
      })
      .toBe(true)
    await expectUnder('renglón 120', 'Corregí el lejano')
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    await expectUnder('renglón 0', 'Resumí el primero')
  })
})
