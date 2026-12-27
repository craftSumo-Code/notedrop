// Instala una versión anterior en Windows, le ofrece la nueva desde un servidor local y comprueba
// que se actualice sola, sin firma, y que las notas sigan ahí.
// Usa la carpeta de datos real de la app: solo para las máquinas de GitHub.
// Uso: node .github/scripts/probar-actualizacion.mjs <instalador anterior> <carpeta de la nueva>
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron } from '@playwright/test'

if (!process.env.CI) throw new Error('Reemplaza la app instalada: solo se puede correr en GitHub')

const [setup, dir] = process.argv.slice(2)
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const home = join(process.env.LOCALAPPDATA, 'Programs', 'notedrop')
const executablePath = join(home, 'notedrop.exe')
const TITLE = 'Nota de antes de actualizar'

const powershell = (command) =>
  execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim()
const running = () =>
  powershell('@(Get-Process notedrop -ErrorAction SilentlyContinue).Count') !== '0'

async function until(what, condition, timeout = 120_000) {
  const end = Date.now() + timeout
  while (!(await condition())) {
    if (Date.now() > end) throw new Error(`No pasó a tiempo: ${what}`)
    await sleep(1000)
  }
}

const requested = []
const server = createServer((request, response) => {
  const name = basename(new URL(request.url, 'http://localhost').pathname)
  requested.push(name)
  const file = join(dir, name)
  if (!existsSync(file)) {
    response.writeHead(404).end()
    return
  }
  createReadStream(file).pipe(response)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

execFileSync(setup, ['/S'])
assert.ok(existsSync(executablePath), 'No se instaló la versión anterior')

// Lo único distinto de una app real: busca las versiones acá y no en GitHub
const config = join(home, 'resources', 'app-update.yml')
assert.match(readFileSync(config, 'utf8'), /provider: github/)
writeFileSync(
  config,
  `provider: generic\nurl: http://127.0.0.1:${server.address().port}\nupdaterCacheDirName: notedrop-updater\n`
)

const before = await _electron.launch({ executablePath })
before.on('console', (message) => console.log(`[app] ${message.text()}`))
assert.equal(await before.evaluate(({ app }) => app.getVersion()), '0.0.1')
const page = await before.firstWindow()
await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
await page.getByRole('textbox', { name: 'Título', exact: true }).fill(TITLE)

const button = page.getByRole('button', { name: 'Reiniciar y actualizar' })
await button.waitFor({ timeout: 120_000 }).catch((error) => {
  console.error(`Pedidos al servidor: ${requested.join(', ') || 'ninguno'}`)
  throw error
})
const closed = before.waitForEvent('close', { timeout: 60_000 })
await button.click()
await closed
console.log('La versión anterior descargó la nueva y se cerró para instalarla')

await until(
  `que se instale la ${version}`,
  () =>
    existsSync(executablePath) &&
    powershell(`(Get-Item '${executablePath}').VersionInfo.ProductVersion`).startsWith(version)
)
await until('que la app se vuelva a abrir', running)
console.log('Se instaló y se volvió a abrir sola')

powershell('Stop-Process -Name notedrop -Force')
await until('que se cierre', () => !running())
server.close()

const after = await _electron.launch({ executablePath })
try {
  assert.equal(await after.evaluate(({ app }) => app.getVersion()), version)
  const window = await after.firstWindow()
  await window.getByRole('button', { name: new RegExp(`^${TITLE}`) }).waitFor({ timeout: 30_000 })
  assert.match(readFileSync(config, 'utf8'), /provider: github/)
  console.log(`Actualizada de 0.0.1 a ${version}, con sus notas. Pedidos: ${requested.join(', ')}`)
} finally {
  await after.close()
}
