// Abre la app instalada con una base nueva y comprueba que empieza sin notas.
// Uso: node .github/scripts/probar-instalada.mjs <ejecutable>
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from '@playwright/test'

const [executablePath] = process.argv.slice(2)
const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
const app = await _electron.launch({
  executablePath,
  env: { ...process.env, NOTEDROP_DB: join(dir, 'test.db') }
})

try {
  const page = await app.firstWindow()
  await page.getByText('No hay notas.').waitFor({ timeout: 30_000 })
  const info = await app.evaluate(
    ({ app }) => `${app.getVersion()} ${process.platform}-${process.arch}`
  )
  console.log(`La app abre y empieza sin notas: noteDrop ${info}`)
} finally {
  await app.close()
}
