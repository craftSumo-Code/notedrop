import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import { appEnv } from './env'

const BODY = '- [x] uno\n- [x] dos\n- [x] tres\n- [ ] cuatro\n\n```\n- [ ] en código\n```'

test('la lista muestra el progreso de las tareas y lo actualiza al editar', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(join(dir, 'test.db')) })
    const page = await app.firstWindow()
    const items = page.locator('section ul > li')
    const note = items.locator('button[data-selected="true"]')
    const body = page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
    const progress = page.locator('section').getByText(/\d+ de \d+/)

    await expect(items).toHaveCount(4)
    await expect(progress).toHaveCount(0)

    await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
    await expect(items).toHaveCount(5)
    await body.fill(BODY)

    await expect(progress).toHaveCount(1)
    await expect(note).toHaveAccessibleName(/3 de 4\s+tareas completadas/)
    await expect(page.locator('main').getByText(/\d+ de \d+/)).toHaveCount(0)
    const bar = note.locator('[aria-hidden="true"] > span')
    const width = async (): Promise<number> => (await bar.boundingBox())!.width
    const track = (await bar.locator('..').boundingBox())!.width
    expect((await width()) / track).toBeCloseTo(0.75, 1)

    await body.fill(BODY.replace('- [ ] cuatro', '- [X] cuatro'))
    await expect(note).toHaveAccessibleName(/4 de 4\s+tareas completadas/)
    expect((await width()) / track).toBeCloseTo(1, 1)

    await body.fill('sin tareas')
    await expect(progress).toHaveCount(0)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
