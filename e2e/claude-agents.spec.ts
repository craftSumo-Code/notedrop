import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  _electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import type { AgentRequest, Api } from '../src/shared/types'
import { editorText } from './editor-text'
import { appEnv } from './env'

// The window of the app, as the code run with page.evaluate sees it
declare const window: { api: Api }

const KEY = 'sk-ant-clave-de-prueba'
const FIRST = 'tendrian q ver esto'
const SECOND = 'Un párrafo largo para resumir'
const BODY = [FIRST, SECOND, 'Libre'].join('\n\n')

type Call = { model: string; content: string }

/** A stand-in for the API: only KEY works, and each paragraph gets the answer set for it. */
type FakeClaude = {
  url: string
  calls: Call[]
  /** The text of the answer, an HTTP error or no answer at all. */
  answers: Map<string, string | number | null>
  /** Calls the app hung up on. */
  aborted: number
  close: () => void
}

async function fakeClaude(): Promise<FakeClaude> {
  const server = createServer((request, response) => {
    const send = (status: number, body: object): void => {
      response.writeHead(status, { 'content-type': 'application/json', 'x-should-retry': 'false' })
      response.end(JSON.stringify(body))
    }
    const fail = (status: number): void =>
      send(status, { type: 'error', error: { type: 'error', message: 'detalle' } })

    let raw = ''
    request.on('data', (chunk) => (raw += chunk))
    request.on('end', () => {
      if (request.headers.authorization !== `Bearer ${KEY}`) return fail(401)
      if (request.url?.startsWith('/v1/models')) {
        return send(200, { data: [], has_more: false, first_id: null, last_id: null })
      }
      const { model, messages } = JSON.parse(raw)
      const content: string = messages[0].content
      claude.calls.push({ model, content })
      const answer = [...claude.answers].find(([paragraph]) => content.includes(paragraph))?.[1]
      if (typeof answer === 'number') return fail(answer)
      if (answer === null || answer === undefined) {
        response.on('close', () => claude.aborted++)
        return
      }
      send(200, {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model,
        content: [{ type: 'text', text: answer }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 }
      })
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const claude: FakeClaude = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls: [],
    answers: new Map(),
    aborted: 0,
    close: () => {
      server.closeAllConnections()
      server.close()
    }
  }
  return claude
}

type Session = { page: Page; claude: FakeClaude; dir: string }

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const claude = await fakeClaude()
  let app: ElectronApplication | undefined
  try {
    app = await _electron.launch({
      args: ['.'],
      env: {
        ...appEnv(join(dir, 'test.db')),
        ANTHROPIC_BASE_URL: claude.url,
        NOTEDROP_AGENT_DELAY_FACTOR: '0'
      },
      colorScheme: 'dark'
    })
    const page = await app.firstWindow()
    await expect(page.locator('section ul > li').first()).toBeVisible()
    await run({ page, claude, dir })
  } finally {
    await app?.close()
    claude.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const main = (page: Page): Locator => page.locator('main')
const button = (scope: Page | Locator, name: string): Locator =>
  scope.getByRole('button', { name, exact: true })
const body = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Texto de la nota', exact: true })
const review = (page: Page): Locator => page.getByRole('group', { name: 'Pedido para revisar' })
const locks = (page: Page): Locator => page.getByRole('img', { name: 'Párrafo bloqueado' })
const modelOf = (dialog: Locator, name: string): Locator =>
  dialog.getByLabel(`Modelo de ${name}`, { exact: true })

const requests = (page: Page): Promise<AgentRequest[]> =>
  page.evaluate(() => window.api.requests.list())
const savedBody = async (page: Page): Promise<string | undefined> =>
  (await page.evaluate(() => window.api.notes.list())).find((n) => n.title === 'Con Claude')?.body

async function openApi(page: Page): Promise<Locator> {
  await button(page, 'Configuración').click()
  const dialog = page.getByRole('dialog', { name: 'Configuración' })
  await button(dialog, 'API de Claude').click()
  return dialog
}

async function saveKey(page: Page, key = KEY): Promise<Locator> {
  const dialog = await openApi(page)
  await dialog.locator('input[type=password]').fill(key)
  await button(dialog, 'Comprobar y guardar').click()
  return dialog
}

/** A note open in the editor with a draft on each of its first two paragraphs. */
async function addNote(page: Page): Promise<void> {
  await page.evaluate(
    async ([content, first, second]) => {
      const note = await window.api.notes.create()
      await window.api.notes.update(note.id, { title: 'Con Claude', body: content })
      await window.api.requests.create(note.id, 1, first, 'Corregí la ortografía')
      await window.api.requests.create(note.id, 3, second, 'Resumí esto')
    },
    [BODY, FIRST, SECOND]
  )
  await page.reload()
  await expect(page.locator('[data-request-row]')).toHaveCount(2)
}

async function openReview(page: Page): Promise<void> {
  await page
    .locator('aside')
    .getByRole('button', { name: /^Agentes/ })
    .click()
  await page
    .getByRole('region', { name: 'Agentes' })
    .getByRole('button', { name: /^Para revisar/ })
    .click()
}

test('la clave se comprueba, se cambia y se quita, y no vuelve a la pantalla', async () => {
  await withApp(async ({ page, dir }) => {
    const dialog = await saveKey(page, 'sk-ant-equivocada')
    await expect(dialog.getByRole('alert')).toContainText('Claude rechazó esta clave')
    await expect(modelOf(dialog, 'Corrector')).toBeDisabled()

    await dialog.locator('input[type=password]').fill(KEY)
    await button(dialog, 'Comprobar y guardar').click()
    await expect(dialog.getByText('Clave comprobada')).toBeVisible()
    await expect(dialog.getByRole('status')).toContainText('Los agentes responden con Claude')
    await expect(dialog.locator('input[type=password]')).toHaveCount(0)

    const settings = await page.evaluate(() => window.api.settings.get())
    expect(JSON.stringify(settings)).not.toContain(KEY)
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    for (const file of files.filter((entry) => entry.isFile())) {
      expect(readFileSync(join(file.parentPath, file.name)).includes(KEY), file.name).toBe(false)
    }

    // A wrong one leaves the one there was
    await button(dialog, 'Cambiar').click()
    await dialog.locator('input[type=password]').fill('sk-ant-equivocada')
    await button(dialog, 'Comprobar y guardar').click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await button(dialog, 'Cancelar').click()
    await expect(dialog.getByText('Clave comprobada')).toBeVisible()

    await button(dialog, 'Quitar').click()
    await button(dialog, 'Cancelar').click()
    await button(dialog, 'Quitar').click()
    await button(dialog, 'Quitar clave').click()
    await expect(dialog.getByRole('status')).toContainText('textos simulados')
    await expect(modelOf(dialog, 'Corrector')).toBeDisabled()
  })
})

test('cada agente responde con su modelo y la propuesta se acepta o se descarta', async () => {
  await withApp(async ({ page, claude }) => {
    claude.answers.set(FIRST, 'tendrían que ver esto\n\n- y algo más')
    claude.answers.set(SECOND, 'Resumido')
    const dialog = await saveKey(page)
    await expect(dialog.getByLabel('Para todos')).toHaveValue('claude-opus-5-6')
    await modelOf(dialog, 'Corrector').selectOption('Claude Haiku 5.5')
    await expect(modelOf(dialog, 'Corrector')).toHaveValue('claude-haiku-5-5')
    await expect(dialog.getByLabel('Para todos').locator('option:checked')).toHaveText('Distintos')
    await page.keyboard.press('Escape')

    await addNote(page)
    await button(main(page), 'Enviar todo').click()
    await expect(review(page)).toHaveCount(2)
    expect(claude.calls.map(({ model }) => model).sort()).toEqual([
      'claude-haiku-5-5',
      'claude-opus-5-6'
    ])
    // The rest of the note stays home
    for (const { content } of claude.calls) expect(content).not.toContain('Libre')

    await expect(review(page).first().getByRole('group', { name: 'Propuesta' })).toContainText(
      'tendrían que ver esto'
    )
    await button(review(page).first(), 'Aceptar').click()
    await expect(review(page)).toHaveCount(1)
    const accepted = ['tendrían que ver esto\n\n- y algo más', SECOND, 'Libre'].join('\n\n')
    expect(await editorText(body(page))).toBe(accepted)
    expect(await savedBody(page)).toBe(accepted)

    await button(review(page), 'Descartar').click()
    await expect(review(page)).toHaveCount(0)
    await expect(locks(page)).toHaveCount(0)
    expect(await savedBody(page)).toBe(accepted)
    expect((await requests(page)).map((r) => r.status)).toEqual(['accepted', 'discarded'])

    // Accepting is one more edit: it can be undone
    await body(page).focus()
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => savedBody(page)).toBe(BODY)
  })
})

test('desde Para revisar se ven los dos textos y se resuelven sin abrir la nota', async () => {
  await withApp(async ({ page }) => {
    await addNote(page)
    // Without a key: the simulated ones are reviewed the same way
    await button(main(page), 'Enviar todo').click()
    await expect(review(page)).toHaveCount(2)
    await openReview(page)

    await expect(main(page).getByText('2 pedidos en 1 nota')).toBeVisible()
    await expect(main(page).getByRole('group', { name: 'Texto actual' })).toHaveText([
      `-${FIRST}`,
      `-${SECOND}`
    ])
    await expect(main(page).getByRole('group', { name: 'Propuesta' }).first()).toHaveText(
      '+tendrían que ver esto'
    )

    await button(main(page), 'Aceptar').first().click()
    await expect(main(page).getByText('1 pedido en 1 nota')).toBeVisible()
    await button(main(page), 'Descartar').click()
    await expect(main(page).getByText('No hay pedidos aquí todavía')).toBeVisible()
    expect(await savedBody(page)).toBe(['tendrían que ver esto', SECOND, 'Libre'].join('\n\n'))
  })
})

test('si el párrafo ya no está, lo dice y se puede descartar', async () => {
  await withApp(async ({ page }) => {
    await addNote(page)
    await button(main(page), 'Enviar todo').click()
    await expect(review(page)).toHaveCount(2)
    await page.evaluate(async () => {
      const note = (await window.api.notes.list()).find((n) => n.title === 'Con Claude')!
      await window.api.notes.update(note.id, { title: note.title, body: 'Otra cosa' })
    })
    await page.reload()
    await openReview(page)

    await button(main(page), 'Aceptar').first().click()
    await expect(main(page).getByRole('alert')).toContainText('No se pudo aplicar')
    expect(await savedBody(page)).toBe('Otra cosa')
    await button(main(page), 'Descartar').first().click()
    await expect(main(page).getByText('1 pedido en 1 nota')).toBeVisible()
  })
})

test('si Claude falla, el borrador dice por qué hasta que se vuelve a enviar', async () => {
  await withApp(async ({ page, claude }) => {
    claude.answers.set(FIRST, 429)
    claude.answers.set(SECOND, 'Resumido')
    await saveKey(page)
    await page.keyboard.press('Escape')
    await addNote(page)
    await button(main(page), 'Enviar todo').click()

    const draft = page.getByRole('group', { name: 'Pedido 1 en borrador' })
    await expect(draft).toContainText('Llegaste al límite de uso de Claude')
    await expect(review(page)).toHaveCount(1)
    await button(main(page), 'Ver borradores').click()
    await expect(main(page).getByText('Llegaste al límite de uso de Claude')).toBeVisible()

    claude.answers.set(FIRST, 'tendrían')
    await button(main(page), 'Enviar todo').click()
    await expect
      .poll(async () => (await requests(page)).map((r) => [r.status, r.error]))
      .toEqual([
        ['review', null],
        ['review', null]
      ])
  })
})

test('Detener todo corta las llamadas', async () => {
  await withApp(async ({ page, claude }) => {
    await saveKey(page)
    await page.keyboard.press('Escape')
    await addNote(page)
    await button(main(page), 'Enviar todo').click()
    await expect.poll(() => claude.calls.length).toBe(2)

    await button(main(page), 'Detener todo').click()
    await button(page.getByRole('dialog'), 'Detener').click()

    await expect(page.locator('[data-request-row]')).toHaveCount(2)
    await expect.poll(() => claude.aborted).toBe(2)
    expect((await requests(page)).map((r) => [r.status, r.error])).toEqual([
      ['draft', null],
      ['draft', null]
    ])
  })
})
