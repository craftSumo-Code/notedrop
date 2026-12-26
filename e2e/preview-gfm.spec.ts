import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

const BODY = [
  '| Col | Precio |',
  '| --- | ---: |',
  '| uno | 10 |',
  '',
  '- [x] hecha',
  '- [ ] pendiente',
  '- normal',
  '',
  'texto[^1]',
  '',
  '[^1]: al pie'
].join('\n')

test('la vista previa muestra tablas, casillas y notas al pie', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const preview = page.getByRole('region', { name: 'Vista previa', exact: true })

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('')
    await page.getByRole('textbox', { name: 'Texto de la nota', exact: true }).fill(BODY)
    await page.locator('main').getByRole('button', { name: 'Vista previa', exact: true }).click()

    await expect(preview.getByRole('columnheader')).toHaveText(['Col', 'Precio'])
    await expect(preview.getByRole('cell')).toHaveText(['uno', '10'])
    await expect(preview.getByRole('cell', { name: '10' })).toHaveCSS('text-align', 'right')

    const boxes = preview.getByRole('checkbox')
    await expect(boxes).toHaveCount(2)
    await expect(boxes.nth(0)).toBeChecked()
    await expect(boxes.nth(1)).not.toBeChecked()
    await expect(boxes.nth(1)).toBeDisabled()

    await expect(preview.getByRole('heading', { name: 'Notas al pie' })).toBeVisible()
    await expect(preview.getByRole('link', { name: '1', exact: true })).not.toHaveAttribute(
      'target'
    )
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
