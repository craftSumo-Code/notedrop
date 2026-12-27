import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { _electron } from '@playwright/test'

const [before, after] = process.argv.slice(2)
const executablePath = join(process.env.LOCALAPPDATA, 'Programs', 'notedrop', 'notedrop.exe')
const TITLE = 'Nota hecha en la 1.0.0'
async function open(version, run) {
  const app = await _electron.launch({ executablePath })
  try {
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), version)
    await run(await app.firstWindow())
  } finally {
    await app.close()
  }
}
execFileSync(before, ['/S'])
await open('1.0.0', async (page) => {
  await page.getByRole('button', { name: 'Nueva nota', exact: true }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(TITLE)
  await page.waitForTimeout(1500)
})
execFileSync(after, ['/S'])
await open('0.1.0', (page) =>
  page.getByRole('button', { name: new RegExp(`^${TITLE}`) }).waitFor({ timeout: 30_000 })
)
console.log('La 0.1.0 se instaló sobre la 1.0.0 y conservó la nota')
