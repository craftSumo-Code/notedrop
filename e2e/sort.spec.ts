import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { appEnv } from './env'

test('el chip de orden cambia y recuerda el orden de la lista', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()
    const chip = (p: Page): ReturnType<Page['getByRole']> =>
      p.getByRole('button', { name: /^Ordenar:/ })
    const option = (p: Page, name: string): ReturnType<Page['getByRole']> =>
      p.getByRole('menuitemradio', { name, exact: true })

    await expect(page.locator('section ul > li')).toHaveCount(4)
    await expect(chip(page)).toHaveAccessibleName('Ordenar: Fecha de edición, descendente')

    await chip(page).click()
    await option(page, 'Título').click()
    await expect(chip(page)).toHaveAccessibleName('Ordenar: Título, ascendente')
    const asc = await page
      .locator('section ul > li')
      .evaluateAll((lis) => lis.map((li) => li.querySelector('.font-bold')?.textContent ?? ''))
    expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })))

    await chip(page).click()
    await option(page, 'Título').click()
    await expect(chip(page)).toHaveAccessibleName('Ordenar: Título, descendente')
    const desc = await page
      .locator('section ul > li')
      .evaluateAll((lis) => lis.map((li) => li.querySelector('.font-bold')?.textContent ?? ''))
    expect(desc).toEqual([...asc].reverse())

    await app.close()
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()
    await expect(chip(page)).toHaveAccessibleName('Ordenar: Título, descendente')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
