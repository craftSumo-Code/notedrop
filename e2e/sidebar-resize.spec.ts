import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { appEnv } from './env'

async function launch(dbPath: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
  return { app, page: await app.firstWindow() }
}

test('el sidebar se redimensiona entre 200 y 400 y recuerda el ancho', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    let page: Page
    ;({ app, page } = await launch(dbPath))
    const handle = page.getByRole('separator', { name: 'Ancho del sidebar', exact: true })

    await expect(handle).toHaveAttribute('aria-valuenow', '280')

    const box = await handle.boundingBox()
    if (!box) throw new Error('handle sin tamaño')
    const y = box.y + box.height / 2
    const x = box.x + box.width / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 60, y, { steps: 5 })
    await page.mouse.up()
    await expect(handle).toHaveAttribute('aria-valuenow', '340')

    await page.mouse.move(x + 60, y)
    await page.mouse.down()
    await page.mouse.move(x + 400, y, { steps: 5 })
    await page.mouse.up()
    await expect(handle).toHaveAttribute('aria-valuenow', '400')

    await handle.focus()
    for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowLeft')
    await expect(handle).toHaveAttribute('aria-valuenow', '200')

    await handle.press('ArrowRight')
    await expect(handle).toHaveAttribute('aria-valuenow', '210')

    await app.close()
    ;({ app, page } = await launch(dbPath))
    const reopened = page.getByRole('separator', { name: 'Ancho del sidebar', exact: true })
    await expect(reopened).toHaveAttribute('aria-valuenow', '210')

    await reopened.dblclick()
    await expect(reopened).toHaveAttribute('aria-valuenow', '280')
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
