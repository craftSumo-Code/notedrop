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
import { TEXT_END, editorText } from './editor-text'
import { appEnv } from './env'

type Session = { app: ElectronApplication; page: Page; body: Locator }

async function withEditor(run: (session: Session) => Promise<void>): Promise<void> {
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
    await run({ app, page, body })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

test('el editor muestra texto plano con números de línea y ocupa todo el alto', async () => {
  await withEditor(async ({ page, body }) => {
    await expect(body).toHaveCSS('font-family', /^ui-monospace/)
    await expect(body).toHaveCSS('font-size', '13px')
    await expect(body).toHaveCSS('line-height', '21px')
    await expect(body).toHaveCSS('color', 'rgb(173, 184, 184)')
    await expect(body).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(body).toHaveCSS('padding', '0px')
    await expect(body).toHaveAttribute('spellcheck', 'true')
    await expect(page.locator('.cm-gutters')).toHaveCSS('background-color', 'rgb(0, 27, 34)')
    await expect(page.locator('.cm-activeLine')).toHaveCount(0)

    const box = (await body.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(480)
    await page.getByRole('textbox', { name: 'Título', exact: true }).click()
    await body.click({ position: { x: 200, y: box.height - 10 } })
    await expect(body).toBeFocused()

    await expect(body).toHaveCSS('white-space', 'pre-wrap')
    await body.fill('a'.repeat(300))
    const overflow = await page
      .locator('.cm-scroller')
      .evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBe(0)
  })
})

test('deshacer y rehacer alcanzan al menú / y a las listas', async () => {
  await withEditor(async ({ app, page, body }) => {
    await body.click()
    await page.keyboard.type('/lista')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('- ')

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => editorText(body)).toBe('/lista')
    await page.keyboard.press('ControlOrMeta+Shift+Z')
    await expect.poll(() => editorText(body)).toBe('- ')

    await page.keyboard.type('uno')
    await page.keyboard.press('Enter')
    await expect.poll(() => editorText(body)).toBe('- uno\n- ')
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => editorText(body)).toBe('- uno')

    // Same path as the Edit menu of the system
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.undo())
    await expect.poll(() => editorText(body)).toBe('- ')
  })
})

test('Enter, Tab, copiar y los atajos de la app no tocan el texto de más', async () => {
  await withEditor(async ({ app, page, body }) => {
    const clipboard = (): Promise<string> =>
      app.evaluate((electron) => electron.clipboard.readText())

    await body.click()
    await page.keyboard.type('  sangrado')
    await page.keyboard.press('Enter')
    await page.keyboard.type('a')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('b')
    const text = '  sangrado\na\nb'
    await expect.poll(() => editorText(body)).toBe(text)

    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ControlOrMeta+c')
    await expect.poll(clipboard).toBe(text)
    await page.keyboard.press('ArrowRight')

    await app.evaluate((electron) => electron.clipboard.writeText('previo'))
    await page.keyboard.press('ControlOrMeta+c')
    await page.keyboard.press('ControlOrMeta+x')
    expect(await clipboard()).toBe('previo')
    await expect.poll(() => editorText(body)).toBe(text)

    for (const shortcut of ['/', '/', '[', ']', 'Shift+f', 'Shift+f']) {
      await page.keyboard.press(`ControlOrMeta+${shortcut}`)
    }
    await body.click()
    await expect.poll(() => editorText(body)).toBe(text)

    await page.keyboard.press('Tab')
    await expect(body).not.toBeFocused()
    await expect.poll(() => editorText(body)).toBe(text)
  })
})

test('en Dividido una nota larga scrollea dentro del editor', async () => {
  await withEditor(async ({ page, body }) => {
    const title = page.getByRole('textbox', { name: 'Título', exact: true })
    const preview = page.getByRole('region', { name: 'Vista previa', exact: true })
    const scroller = page.locator('.cm-scroller')
    const viewportHeight = await page.evaluate(() => window.innerHeight)
    await page.getByRole('button', { name: 'Dividido', exact: true }).click()

    // Short in the preview on purpose: a taller preview stretches the row, as it did with a textarea
    for (const text of [Array(100).fill('x').join('\n'), 'a'.repeat(2000)]) {
      await body.fill(text)
      await body.press(TEXT_END)
      await page.keyboard.type(' fin')

      await expect(body).toContainText('fin')
      const box = (await scroller.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(viewportHeight)
      await expect(title).toBeInViewport({ ratio: 1 })
      await expect(preview).toBeInViewport()
      const hidden = await scroller.evaluate((el) => el.scrollHeight - el.clientHeight)
      expect(hidden).toBeGreaterThan(0)
    }
  })
})

test('Backspace en el sangrado borra un solo espacio', async () => {
  await withEditor(async ({ page, body }) => {
    const keys = process.platform === 'darwin' ? ['Backspace', 'Control+h'] : ['Backspace']
    await body.click()

    for (const key of keys) {
      await body.fill('')
      await page.keyboard.type('    x')
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press(key)
      await expect.poll(() => editorText(body)).toBe('   x')

      await body.fill('')
      await page.keyboard.type('    ')
      await page.keyboard.press(key)
      await expect.poll(() => editorText(body)).toBe('   ')
    }
  })
})

test('Home y Cmd+Izquierda van a la columna 0 de una línea sangrada', async () => {
  await withEditor(async ({ page, body }) => {
    const keys = process.platform === 'darwin' ? ['Home', 'Meta+ArrowLeft'] : ['Home']
    await body.click()

    for (const key of keys) {
      await body.fill('')
      await page.keyboard.type('    - item')
      await page.keyboard.press(key)
      await page.keyboard.type('|')
      await expect.poll(() => editorText(body)).toBe('|    - item')

      await body.fill('')
      await page.keyboard.type('    - item')
      await page.keyboard.press(`Shift+${key}`)
      await page.keyboard.press('Backspace')
      await expect.poll(() => editorText(body)).toBe('')

      const wrapped = 'palabra '.repeat(60)
      await body.fill(wrapped)
      await body.press(TEXT_END)
      await page.keyboard.press(key)
      await page.keyboard.press(key)
      await page.keyboard.type('|')
      await expect.poll(async () => (await editorText(body)).indexOf('|')).toBeGreaterThan(0)
    }
  })
})

test('las tabulaciones miden lo mismo que en un textarea', async () => {
  await withEditor(async ({ app, page, body }) => {
    const text = 'a\tb\tc\t'.repeat(60)
    await app.evaluate((electron, value) => electron.clipboard.writeText(value), text)
    await body.click()
    await page.keyboard.press('ControlOrMeta+v')
    await expect.poll(() => editorText(body)).toBe(text)

    const textareaHeight = await body.evaluate((el, value) => {
      const textarea = document.createElement('textarea')
      const { font, lineHeight, width } = getComputedStyle(el)
      Object.assign(textarea.style, { font, lineHeight, width, height: '0', padding: '0' })
      textarea.value = value
      document.body.append(textarea)
      const height = textarea.scrollHeight
      textarea.remove()
      return height
    }, text)
    const line = (await body.locator('.cm-line').boundingBox())!
    expect(line.height).toBe(textareaHeight)
  })
})

test('cada nota abre con su texto y el menú / queda junto al cursor en una nota larga', async () => {
  await withEditor(async ({ page, body }) => {
    const notes = page.locator('section ul > li button')
    const long = Array.from({ length: 60 }, (_, i) => `renglón ${i + 1}`).join('\n')

    await body.fill(long)
    await body.press(TEXT_END)
    await page.keyboard.type('\n/')
    const menu = page.getByRole('listbox', { name: 'Comandos', exact: true })
    await expect(menu).toBeInViewport()
    const slashLine = (await body.locator('.cm-line').last().boundingBox())!
    const menuBox = (await menu.boundingBox())!
    expect(menuBox.y - (slashLine.y + slashLine.height)).toBeGreaterThan(0)
    expect(menuBox.y - (slashLine.y + slashLine.height)).toBeLessThan(40)

    await page.getByRole('textbox', { name: 'Título', exact: true }).click()
    await expect(menu).toHaveCount(0)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect.poll(() => editorText(body)).toBe('')
    await body.fill('otra nota')

    await notes.filter({ hasText: 'renglón 1' }).click()
    await expect(body).toContainText('renglón')
    await expect(body).not.toContainText('otra nota')
    await notes.filter({ hasText: 'otra nota' }).click()
    await expect.poll(() => editorText(body)).toBe('otra nota')
  })
})
