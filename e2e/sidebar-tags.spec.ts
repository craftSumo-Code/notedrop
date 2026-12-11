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
import { appEnv } from './env'

const TAGS = 25

/** Pixels in the sidebar scrollbar that differ from the sidebar background next to it. */
async function thumbPixels(page: Page): Promise<number> {
  const sb = await page.locator('aside .scroll-thin').evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return {
      x: r.left + el.clientWidth,
      width: el.offsetWidth - el.clientWidth,
      top: r.top,
      height: r.height
    }
  })
  const png = await page.screenshot({
    clip: { x: sb.x - 2, y: sb.top, width: sb.width + 2, height: sb.height }
  })
  return page.evaluate(async (data) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, img.width, img.height).data
    let n = 0
    for (let y = 0; y < img.height; y++) {
      const ref = y * img.width * 4
      for (let x = 3; x < img.width - 1; x++) {
        const i = (y * img.width + x) * 4
        const diff =
          Math.abs(d[i] - d[ref]) +
          Math.abs(d[i + 1] - d[ref + 1]) +
          Math.abs(d[i + 2] - d[ref + 2])
        if (diff > 12) n++
      }
    }
    return n
  }, png.toString('base64'))
}

/** Which element gets the pointer at each column: the scrollbar, the note list edge. */
async function hitColumns(page: Page): Promise<{ scrollbar: string[]; noteList: string[] }> {
  return page.evaluate(() => {
    const el = document.querySelector('aside .scroll-thin') as HTMLElement
    const r = el.getBoundingClientRect()
    const owner = (x: number, y: number): string => {
      const hit = document.elementFromPoint(x, y)
      return hit?.closest('[role=separator]')
        ? 'handle'
        : hit?.closest('.scroll-thin')
          ? 'sidebar'
          : 'other'
    }
    const scrollbar: string[] = []
    for (let x = r.left + el.clientWidth + 0.5; x < r.left + el.offsetWidth; x++) {
      scrollbar.push(owner(x, (r.top + r.bottom) / 2))
    }
    const row = document.querySelectorAll('section ul > li button')[1].getBoundingClientRect()
    const list = document.querySelector('section')!.getBoundingClientRect().left
    const noteList: string[] = []
    for (let dx = 2; dx <= 5; dx++) {
      noteList.push(
        document.elementFromPoint(list + dx, row.top + row.height / 2)?.closest('[role=separator]')
          ? 'handle'
          : 'row'
      )
    }
    return { scrollbar, noteList }
  })
}

test('con muchas etiquetas el sidebar usa una barra fina y las etiquetas se pueden ocultar', async () => {
  test.setTimeout(90_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    let page = await app.firstWindow()
    await page.setViewportSize({ width: 1100, height: 700 })
    const nav = page.getByRole('navigation').first()
    const tagName = page.getByRole('textbox', { name: 'Nombre de la etiqueta', exact: true })
    const tag = (name: string): Locator => nav.getByRole('button', { name, exact: true })
    const hideTags = nav.getByRole('button', { name: 'Ocultar Etiquetas', exact: true })
    const showTags = nav.getByRole('button', { name: 'Mostrar Etiquetas', exact: true })

    // Given: muchas etiquetas, más de las que entran en la ventana
    for (let i = 1; i <= TAGS; i++) {
      await page.getByTitle('Nueva etiqueta').click()
      await tagName.fill(`etiqueta-${i}`)
      await tagName.press('Enter')
      await expect(tagName).toHaveCount(0)
    }

    // When: el sidebar desborda
    const scroller = page.locator('aside .scroll-thin')
    const size = await scroller.evaluate((el: HTMLElement) => ({
      overflows: el.scrollHeight > el.clientHeight,
      scrollbar: el.offsetWidth - el.clientWidth
    }))

    // Then: la barra es fina, no la nativa de 15px
    expect(size.overflows).toBe(true)
    expect(size.scrollbar).toBeLessThanOrEqual(6)

    // Then: el thumb se ve en reposo, con hover y después de scrollear
    expect(await thumbPixels(page)).toBeGreaterThan(500)
    await page.mouse.move(100, 300)
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(200)
    expect(await thumbPixels(page)).toBeGreaterThan(500)

    // Then: el handle de resize no tapa la barra ni el borde de la lista de notas
    const hits = await hitColumns(page)
    expect(hits.scrollbar.every((h) => h === 'sidebar')).toBe(true)
    expect(hits.noteList).toEqual(['row', 'row', 'row', 'row'])

    // When: dos clics en el mismo punto del caret, Then: colapsa y vuelve a abrir sin correrse
    await scroller.evaluate((el) => el.scrollTo(0, 0))
    const box = (await hideTags.boundingBox())!
    await page.mouse.click(box.x + 2, box.y + box.height / 2)
    await expect(tag('etiqueta-1')).toHaveCount(0)
    await expect(showTags).toHaveAttribute('aria-expanded', 'false')
    expect((await showTags.boundingBox())!.x).toBe(box.x)
    await page.mouse.click(box.x + 2, box.y + box.height / 2)
    await expect(tag('etiqueta-1')).toBeVisible()
    await expect(tagName).toHaveCount(0)

    // Given colapsada, When se crea una etiqueta, Then la sección se abre y se ve
    await hideTags.click()
    await page.getByTitle('Nueva etiqueta').click()
    await expect(tagName).toBeVisible()
    await tagName.fill('nueva')
    await tagName.press('Enter')
    await expect(hideTags).toHaveAttribute('aria-expanded', 'true')
    await expect(tag('nueva')).toBeVisible()

    // Given: la app arranca ya desbordada, Then: el thumb se ve sin pasar el mouse
    await app.close()
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    page = await app.firstWindow()
    await page.setViewportSize({ width: 1100, height: 700 })
    await expect(page.getByRole('button', { name: 'nueva', exact: true })).toBeAttached()
    await page.waitForTimeout(300)
    expect(await thumbPixels(page)).toBeGreaterThan(500)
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
