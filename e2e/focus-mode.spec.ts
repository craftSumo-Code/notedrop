import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('Esc sale del editor expandido, y antes cierra el menú que esté abierto', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const sidebar = page.locator('aside')
    const list = page.locator('section')
    const expand = page.getByRole('button', { name: 'Expandir editor', exact: true })
    const title = page.getByRole('textbox', { name: 'Título', exact: true })
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    const commands = page.getByRole('listbox', { name: 'Comandos', exact: true })
    const editorMenu = page.locator('main').getByRole('menu')

    const expectExpanded = async (expanded: boolean): Promise<void> => {
      await expect(expand).toHaveAttribute('aria-pressed', String(expanded))
      await expect(list).toHaveCount(expanded ? 0 : 1)
    }
    const escape = (): Promise<void> => page.keyboard.press('Escape')
    const expandWithShortcut = async (): Promise<void> => {
      await page.keyboard.press('ControlOrMeta+Shift+F')
      await expectExpanded(true)
    }

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(title).toHaveValue('')

    // sin expandir, Esc no expande
    await title.click()
    await escape()
    await expectExpanded(false)
    await expect(sidebar).toBeVisible()

    await expandWithShortcut()
    await title.click()
    await escape()
    await expectExpanded(false)
    await expect(sidebar).toBeVisible()

    await expand.click()
    await expectExpanded(true)
    await body.click()
    await page.keyboard.type('/')
    await expect(commands).toBeVisible()
    await escape()
    await expect(commands).toHaveCount(0)
    await expectExpanded(true)
    await escape()
    await expectExpanded(false)

    // "/" sin comandos que coincidan no muestra menú
    await expandWithShortcut()
    await body.fill('')
    await body.pressSequentially('/zzz')
    await expect(commands).toHaveCount(0)
    await escape()
    await expectExpanded(false)

    const triggers = [
      page.getByRole('button', { name: 'Más acciones', exact: true }),
      page.getByTitle('Cambiar notebook'),
      page.getByRole('button', { name: /^Estado:/ }),
      page.getByRole('button', { name: '+ etiqueta', exact: true })
    ]
    for (const trigger of triggers) {
      // sin expandir también se cierra
      await trigger.click()
      await expect(editorMenu).toBeVisible()
      await escape()
      await expect(editorMenu).toHaveCount(0)
      await expectExpanded(false)

      await expandWithShortcut()
      await trigger.click()
      await expect(editorMenu).toBeVisible()
      await escape()
      await expect(editorMenu).toHaveCount(0)
      await expectExpanded(true)
      await escape()
      await expectExpanded(false)
    }

    await expandWithShortcut()
    await page.getByRole('button', { name: 'Más acciones', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Mover a notebook…', exact: true }).click()
    await expect(editorMenu).toBeVisible()
    await escape()
    await expect(editorMenu).toHaveCount(0)
    await expectExpanded(true)

    // mantener Esc apretado cierra el menú pero no sale
    await page.getByTitle('Cambiar notebook').click()
    await page.keyboard.down('Escape')
    await expect(editorMenu).toHaveCount(0)
    await page.keyboard.down('Escape')
    await page.keyboard.up('Escape')
    await expectExpanded(true)

    // Esc durante una composición IME
    await body.dispatchEvent('keydown', { key: 'Escape', isComposing: true })
    await expectExpanded(true)

    // un menú que quedó abierto en otra nota no consume el Esc
    await page.getByTitle('Cambiar notebook').click()
    await page.keyboard.press('ControlOrMeta+[')
    await expect(editorMenu).toHaveCount(0)
    await escape()
    await expectExpanded(false)

    // un menú del sidebar que quedó abierto al expandir tampoco
    await sidebar.getByRole('button', { name: /^Trabajo/ }).click({ button: 'right' })
    await expect(page.getByRole('menu', { name: 'Acciones de Trabajo' })).toBeVisible()
    await expandWithShortcut()
    await escape()
    await expectExpanded(false)

    // con el sidebar oculto, salir con Esc lo deja oculto
    await page.keyboard.press('ControlOrMeta+/')
    await expect(sidebar).toHaveCount(0)
    await expandWithShortcut()
    await escape()
    await expectExpanded(false)
    await expect(sidebar).toHaveCount(0)

    await page.getByRole('textbox', { name: 'Buscar notas', exact: true }).fill('nada coincide')
    await expect(page.getByText('Elegí una nota')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(list).toHaveCount(0)
    await escape()
    await expect(list).toHaveCount(1)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('con un menú del editor abierto, Esc cierra primero el diálogo que está encima', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const dialog = page.getByRole('dialog')

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await page.getByTitle('Cambiar notebook').click()
    await page.getByTitle('Nuevo notebook', { exact: true }).click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
