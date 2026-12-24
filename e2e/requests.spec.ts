import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron, expect, test, type ElectronApplication } from '@playwright/test'
import type { Api } from '../src/shared/types'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

test('los pedidos se crean, se editan, se quitan y se borran con la nota', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const dbPath = join(dir, 'test.db')
  let app: ElectronApplication | undefined

  try {
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    let page = await app.firstWindow()

    const created = await page.evaluate(async () => {
      const [first, second] = await window.api.notes.list()
      await window.api.requests.create(first.id, 1, first.body, 'Resumí esto')
      const removed = await window.api.requests.create(second.id, 1, second.body, 'Corregí')
      const edited = await window.api.requests.create(second.id, 3, 'Otro', 'Resumí')
      await window.api.requests.update(edited.id, 'Pasalo a una checklist')
      await window.api.requests.remove(removed.id)
      return { first: first.id, requests: await window.api.requests.list() }
    })
    expect(created.requests.map((request) => request.agentName)).toEqual([
      'Resumidor',
      'Organizador'
    ])

    await app.close()
    app = await _electron.launch({ args: ['.'], env: appEnv(dbPath) })
    page = await app.firstWindow()

    expect(await page.evaluate(() => window.api.requests.list())).toEqual(created.requests)

    const rejected = await page.evaluate(async (noteId) => {
      const message = (promise: Promise<unknown>): Promise<string> =>
        promise.then(
          () => 'sin error',
          (error: Error) => error.message
        )
      return [
        await message(window.api.requests.create(noteId, 1, 'Texto', '  ')),
        await message(window.api.requests.create('no-existe', 1, 'Texto', 'Resumí')),
        await message(
          window.api.requests.create(noteId, '1' as unknown as number, 'Texto', 'Resumí')
        ),
        await message(window.api.requests.update(undefined as unknown as string, 'Resumí'))
      ]
    }, created.first)
    expect(rejected).toEqual([
      expect.stringContaining('Falta el pedido'),
      expect.stringContaining('Nota no encontrada'),
      expect.stringContaining('Argumento no válido: línea'),
      expect.stringContaining('Argumento no válido: id')
    ])

    const remaining = await page.evaluate(async (noteId) => {
      await window.api.notes.trash(noteId)
      await window.api.trash.empty()
      return window.api.requests.list()
    }, created.first)
    expect(remaining).toEqual(created.requests.slice(1))
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
