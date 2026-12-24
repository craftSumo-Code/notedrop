import { mkdtempSync, rmSync } from 'fs'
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
import { appEnv } from './env'

type Session = {
  page: () => Page
  button: (name: string) => Locator
  reopen: () => Promise<void>
}

async function withApp(run: (session: Session) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
  const env = appEnv(join(dir, 'test.db'))
  let app: ElectronApplication | undefined
  let page: Page

  const launch = async (): Promise<void> => {
    app = await _electron.launch({ args: ['.'], env })
    page = await app.firstWindow()
    await expect(page.getByTitle('Nuevo notebook')).toBeVisible()
    await expect(
      page.locator('nav').getByRole('button', { name: /^(Ocultar|Mostrar) Notebooks$/ })
    ).toBeVisible()
  }

  try {
    await launch()
    await run({
      page: () => page,
      button: (name) => page.locator('nav').getByRole('button', { name, exact: true }),
      reopen: async () => {
        await app?.close()
        await launch()
      }
    })
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

async function createNotebook(page: Page, name: string, fromTemplate = false): Promise<void> {
  const dialog = page.getByRole('dialog')
  await page.getByTitle('Nuevo notebook').click()
  if (fromTemplate) {
    await dialog.getByRole('radio', { name: /Desarrollo de producto/ }).check()
  }
  await dialog.getByRole('textbox', { name: 'Nombre del notebook', exact: true }).fill(name)
  await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

async function expectSections(
  { button }: Session,
  open: { notebooks: boolean; status: boolean; tags: boolean }
): Promise<void> {
  const sections = [
    ['Notebooks', open.notebooks],
    ['Estado', open.status],
    ['Etiquetas', open.tags]
  ] as const
  for (const [title, isOpen] of sections) {
    const toggle = button(`${isOpen ? 'Ocultar' : 'Mostrar'} ${title}`)
    await expect(toggle).toHaveAttribute('aria-expanded', String(isOpen))
  }
}

const allOpen = { notebooks: true, status: true, tags: true }

test('las secciones y los notebooks desplegados se reabren como quedaron', async () => {
  test.setTimeout(90_000)
  await withApp(async (session) => {
    const { button, reopen } = session

    // Given: la primera vez, las secciones abiertas
    await expectSections(session, allOpen)

    // Given: Trabajo > Clientes > Acme
    await button('Entrar a Trabajo').click()
    await createNotebook(session.page(), 'Clientes')
    await button('Entrar a Clientes').click()
    await createNotebook(session.page(), 'Acme')
    await button('Volver a todos los notebooks').click()
    await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')

    // When: se despliegan los dos niveles y se colapsan Notebooks y Estado
    await button('Abrir Trabajo').click()
    await button('Abrir Clientes').click()
    await button('Ocultar Notebooks').click()
    await button('Ocultar Estado').click()
    await expect(button('Trabajo')).toHaveCount(0)
    await expect(button('Ideas')).toHaveCount(0)
    await expect(button('Todas las notas')).toBeVisible()
    await expect(button('Favoritas')).toBeVisible()
    await expect(button('Papelera')).toBeVisible()
    await expect(session.page().getByTitle('Nuevo notebook')).toBeVisible()
    await reopen()

    // Then: cada sección como estaba y, al expandir, los mismos notebooks desplegados
    await expectSections(session, { notebooks: false, status: false, tags: true })
    await expect(button('Trabajo')).toHaveCount(0)
    await button('Mostrar Notebooks').click()
    await expect(button('Cerrar Trabajo')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Cerrar Clientes')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Acme')).toBeVisible()

    // When: se cierra solo el nivel anidado y se invierten Estado y Etiquetas
    await button('Cerrar Clientes').click()
    await button('Mostrar Estado').click()
    await button('Ocultar Etiquetas').click()
    await reopen()

    // Then
    await expectSections(session, { notebooks: true, status: true, tags: false })
    await expect(button('Cerrar Trabajo')).toBeVisible()
    await expect(button('Abrir Clientes')).toHaveAttribute('aria-expanded', 'false')
    await expect(button('Acme')).toHaveCount(0)

    // When: se cierra el padre con el hijo desplegado
    await button('Abrir Clientes').click()
    await button('Cerrar Trabajo').click()
    await reopen()

    // Then: el padre sigue cerrado y el hijo conserva su estado
    await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')
    await button('Abrir Trabajo').click()
    await expect(button('Cerrar Clientes')).toBeVisible()

    // Then: ocultar el sidebar o expandir el editor tampoco cambia lo abierto
    for (const shortcut of ['ControlOrMeta+/', 'ControlOrMeta+Shift+F']) {
      await session.page().keyboard.press(shortcut)
      await expect(session.page().locator('aside')).toHaveCount(0)
      await session.page().keyboard.press(shortcut)
      await expectSections(session, { notebooks: true, status: true, tags: false })
      await expect(button('Cerrar Trabajo')).toBeVisible()
      await expect(button('Cerrar Clientes')).toBeVisible()
    }
  })
})

test('lo que se reabre solo también se recuerda', async () => {
  test.setTimeout(90_000)
  await withApp(async (session) => {
    const { button, reopen } = session
    const dialog = (): Locator => session.page().getByRole('dialog')

    // Given: Notebooks colapsada, When se cancela el diálogo, Then sigue colapsada
    await button('Ocultar Notebooks').click()
    await session.page().getByTitle('Nuevo notebook').click()
    await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(dialog()).toHaveCount(0)
    await expect(button('Mostrar Notebooks')).toHaveAttribute('aria-expanded', 'false')

    // When: se crea un notebook, Then: la sección se abre y el nuevo se ve
    await createNotebook(session.page(), 'Nuevo')
    await expect(button('Ocultar Notebooks')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Nuevo')).toBeVisible()
    await reopen()
    await expectSections(session, allOpen)

    // When: se crea una etiqueta con Etiquetas colapsada
    await button('Ocultar Etiquetas').click()
    await session.page().getByTitle('Nueva etiqueta').click()
    const tagName = session
      .page()
      .getByRole('textbox', { name: 'Nombre de la etiqueta', exact: true })
    await tagName.fill('urgente')
    await tagName.press('Enter')
    await expect(tagName).toHaveCount(0)
    await reopen()
    await expectSections(session, allOpen)

    // When: una plantilla agrega etiquetas con Notebooks y Etiquetas colapsadas
    await button('Ocultar Notebooks').click()
    await button('Ocultar Etiquetas').click()
    await createNotebook(session.page(), 'AIBR', true)
    await expect(button('Web')).toBeVisible()
    await reopen()
    await expectSections(session, allOpen)

    // When: se mueve un notebook dentro de otro que estaba cerrado
    await button('Ideas').click({ button: 'right' })
    await session.page().getByRole('menuitem', { name: 'Mover notebook…' }).click()
    await dialog().getByText('Trabajo', { exact: true }).click()
    await dialog().getByRole('button', { name: 'Mover', exact: true }).click()
    await expect(dialog()).toHaveCount(0)
    await reopen()

    // Then: el nuevo padre sigue desplegado
    await expect(button('Cerrar Trabajo')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Ideas')).toBeVisible()
  })
})

test('con lo guardado inválido o sin acceso al almacenamiento vale el estado inicial', async () => {
  test.setTimeout(90_000)
  await withApp(async (session) => {
    const { button, reopen } = session
    const store = (value: string): Promise<void> =>
      session.page().evaluate((v) => localStorage.setItem('sidebarSections', v), value)

    await button('Entrar a Trabajo').click()
    await createNotebook(session.page(), 'Clientes')
    await button('Volver a todos los notebooks').click()

    for (const value of ['{"notebooks":false', '{"notebooks":false,"status":false}', 'null']) {
      await store(value)
      await reopen()
      await expectSections(session, allOpen)
      await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')
    }

    // When: leer y guardar lanzan un error
    const errors: Error[] = []
    session.page().on('pageerror', (error) => errors.push(error))
    await button('Ocultar Estado').click()
    await session.page().addInitScript(() => {
      const fail = (): never => {
        throw new DOMException('sin acceso', 'SecurityError')
      }
      Storage.prototype.getItem = fail
      Storage.prototype.setItem = fail
    })
    await session.page().reload()

    // Then: vale el estado inicial y los controles siguen funcionando
    await expectSections(session, allOpen)
    await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')
    await button('Abrir Trabajo').click()
    await expect(button('Clientes')).toBeVisible()
    await button('Ocultar Notebooks').click()
    await expect(button('Trabajo')).toHaveCount(0)
    expect(errors).toEqual([])
  })
})
