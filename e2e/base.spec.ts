import { spawnSync } from 'child_process'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import electronPath from 'electron'

const titles = [
  'Setup de Electron con Vite',
  'Ideas para la búsqueda',
  'Checklist de deploy',
  'Lecturas pendientes'
]

const renameScript = `
  const db = new (require('better-sqlite3'))(process.argv[1])
  db.prepare("UPDATE notes SET title = 'Nota desde SQLite' WHERE title = 'Checklist de deploy'").run()
  db.close()
`

function appEnv(dbPath: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }
  delete env['ELECTRON_RUN_AS_NODE']
  delete env['ELECTRON_RENDERER_URL']
  env['NOTEDROP_DB'] = dbPath
  return env
}

test('la app abre y muestra las notas de la base', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()

    for (const title of titles) {
      await expect(page.getByRole('button', { name: new RegExp(`^${title}`) })).toBeVisible()
    }
    const first = page.getByRole('button', { name: /^Setup de Electron con Vite/ })
    await expect(first).toHaveAttribute('data-selected', 'true')

    await app.close()
    app = undefined

    const result = spawnSync(electronPath as unknown as string, ['-e', renameScript, dbPath], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      encoding: 'utf8'
    })
    expect(result.status, result.stderr).toBe(0)

    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()

    await expect(page.getByRole('button', { name: /^Nota desde SQLite/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Checklist de deploy/ })).toHaveCount(0)
    await expect(page.locator('section ul > li')).toHaveCount(4)
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
