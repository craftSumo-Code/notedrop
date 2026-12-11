import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

test('atrás, adelante y expandir el editor', async () => {
  test.setTimeout(60_000)
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    const page = await app.firstWindow()
    const items = page.locator('section ul > li button')
    const title = page.getByRole('textbox', { name: 'Título', exact: true })
    const backBtn = page.getByRole('button', { name: 'Atrás', exact: true })
    const forwardBtn = page.getByRole('button', { name: 'Adelante', exact: true })
    const expand = page.getByRole('button', { name: 'Expandir editor', exact: true })

    await expect(items).toHaveCount(4)
    const first = await title.inputValue()
    await expect(backBtn).toBeDisabled()
    await expect(forwardBtn).toBeDisabled()

    await items.nth(1).click()
    await expect(title).not.toHaveValue(first)
    const second = await title.inputValue()
    await items.nth(2).click()
    await expect(title).not.toHaveValue(second)
    const third = await title.inputValue()
    expect(new Set([first, second, third]).size).toBe(3)

    await backBtn.click()
    await expect(title).toHaveValue(second)
    await backBtn.click()
    await expect(title).toHaveValue(first)
    await expect(backBtn).toBeDisabled()

    await forwardBtn.click()
    await expect(title).toHaveValue(second)

    await page.keyboard.press('ControlOrMeta+]')
    await expect(title).toHaveValue(third)
    await expect(forwardBtn).toBeDisabled()
    await page.keyboard.press('ControlOrMeta+[')
    await expect(title).toHaveValue(second)

    await expect(page.locator('aside')).toBeVisible()
    await expand.click()
    await expect(expand).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('aside')).toHaveCount(0)
    await expect(page.locator('section')).toHaveCount(0)

    await page.keyboard.press('ControlOrMeta+Shift+F')
    await expect(page.locator('aside')).toBeVisible()
    await expect(page.locator('section')).toBeVisible()
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
