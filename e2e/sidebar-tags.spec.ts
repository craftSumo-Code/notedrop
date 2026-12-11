import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Locator } from '@playwright/test'
import { appEnv } from './env'

const TAGS = 25

test('con muchas etiquetas el sidebar usa una barra fina y las etiquetas se pueden ocultar', async () => {
  test.setTimeout(90_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    await page.setViewportSize({ width: 1100, height: 700 })
    const nav = page.getByRole('navigation').first()
    const tagName = page.getByRole('textbox', { name: 'Nombre de la etiqueta', exact: true })
    const tag = (n: number): Locator =>
      nav.getByRole('button', { name: `etiqueta-${n}`, exact: true })
    const hideTags = nav.getByRole('button', { name: 'Ocultar Etiquetas', exact: true })
    const showTags = nav.getByRole('button', { name: 'Mostrar Etiquetas', exact: true })

    // Given: muchas etiquetas, más de las que entran en la ventana
    for (let i = 1; i <= TAGS; i++) {
      await page.getByTitle('Nueva etiqueta').click()
      await tagName.fill(`etiqueta-${i}`)
      await tagName.press('Enter')
    }
    await expect(tag(TAGS)).toBeAttached()

    // When: el sidebar desborda
    const scroller = page.locator('aside div.min-h-0')
    const size = await scroller.evaluate((el: HTMLElement) => ({
      overflows: el.scrollHeight > el.clientHeight,
      scrollbar: el.offsetWidth - el.clientWidth
    }))

    // Then: la barra es fina, no la nativa de 15px
    expect(size.overflows).toBe(true)
    expect(size.scrollbar).toBeLessThanOrEqual(6)

    // When/Then: Etiquetas se oculta y se muestra
    await hideTags.click()
    await expect(tag(1)).toHaveCount(0)
    await expect(showTags).toHaveAttribute('aria-expanded', 'false')

    // Given colapsada, When "Nueva etiqueta", Then el input se ve igual
    await page.getByTitle('Nueva etiqueta').click()
    await expect(tagName).toBeVisible()
    await tagName.press('Escape')

    await showTags.click()
    await expect(tag(1)).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('las secciones usan el mismo caret que los notebooks', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const nav = page.getByRole('navigation').first()
    const button = (name: string): Locator => nav.getByRole('button', { name, exact: true })
    const svg = (name: string): Promise<string> =>
      button(name)
        .locator('svg')
        .evaluate((el) => el.outerHTML)

    // Given: un notebook con hijo, para que tenga caret
    await button('Trabajo').hover()
    await button('Entrar a Trabajo').click()
    await nav.getByTitle('Nuevo notebook en Trabajo', { exact: true }).click()
    const notebookName = page.getByRole('textbox', { name: 'Nombre del notebook', exact: true })
    await notebookName.fill('Clientes')
    await notebookName.press('Enter')
    await expect(notebookName).toHaveCount(0)
    await nav.getByRole('button', { name: 'Volver a todos los notebooks' }).click()

    // Then cerrado: caret del notebook = caret de las secciones colapsadas
    const closedNotebook = await svg('Abrir Trabajo')
    await button('Ocultar Estado').click()
    await button('Ocultar Etiquetas').click()
    expect(await svg('Mostrar Estado')).toBe(closedNotebook)
    expect(await svg('Mostrar Etiquetas')).toBe(closedNotebook)

    // Then abierto: caret del notebook = caret de las secciones abiertas
    await button('Abrir Trabajo').click()
    const openNotebook = await svg('Cerrar Trabajo')
    await button('Mostrar Estado').click()
    await button('Mostrar Etiquetas').click()
    expect(await svg('Ocultar Estado')).toBe(openNotebook)
    expect(await svg('Ocultar Etiquetas')).toBe(openNotebook)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
