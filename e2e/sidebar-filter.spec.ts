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
  field: (list: 'Notebooks' | 'Etiquetas') => Locator
  stored: () => Promise<string | null>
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
    await expect(
      page.locator('nav').getByRole('button', { name: 'Buscar en Notebooks', exact: true })
    ).toBeVisible()
    await expect(
      page.locator('nav').getByRole('button', { name: 'electron', exact: true })
    ).toBeAttached()
  }

  try {
    await launch()
    await run({
      page: () => page,
      button: (name) => page.locator('nav').getByRole('button', { name, exact: true }),
      field: (list) => page.getByRole('textbox', { name: `Filtrar ${list}`, exact: true }),
      stored: () => page.evaluate(() => localStorage.getItem('sidebarSections')),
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

async function createNotebook(page: Page, title: string, name: string): Promise<void> {
  const dialog = page.getByRole('dialog')
  await page.getByTitle(title, { exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Nombre del notebook', exact: true }).fill(name)
  await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

test('la lupa de Notebooks filtra el árbol sin cambiar lo que se guarda', async () => {
  test.setTimeout(90_000)
  await withApp(async ({ page, button, field, stored, reopen }) => {
    const notebookField = (): Locator => field('Notebooks')
    const noResults = (): Locator => page().getByText('Ningún notebook coincide')

    // Given: Trabajo > Clientes > Diseño, con todo cerrado
    await button('Entrar a Trabajo').click()
    await createNotebook(page(), 'Nuevo notebook en Trabajo', 'Clientes')
    await button('Entrar a Clientes').click()
    await createNotebook(page(), 'Nuevo notebook en Clientes', 'Diseño')
    await button('Volver a todos los notebooks').click()
    await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')
    await expect(button('Buscar en Estado')).toHaveCount(0)
    const before = await stored()

    // When: se abre la lupa sin escribir, Then: la lista normal
    await button('Buscar en Notebooks').click()
    await expect(notebookField()).toBeFocused()
    await expect(button('Proyectos')).toBeVisible()
    await expect(button('Clientes')).toHaveCount(0)

    // When: se escribe sin acentos y en mayúsculas
    await notebookField().fill('DISENO')

    // Then: la coincidencia con sus padres, nada más, y la lista de etiquetas intacta
    await expect(button('Trabajo')).toBeVisible()
    await expect(button('Clientes')).toBeVisible()
    await expect(button('Diseño')).toBeVisible()
    await expect(button('Proyectos')).toHaveCount(0)
    await expect(button('Ideas')).toHaveCount(0)
    await expect(button('Cerrar Trabajo')).toHaveCount(0)
    await expect(button('Abrir Trabajo')).toHaveCount(0)
    await expect(button('electron')).toBeVisible()

    await notebookField().fill('   ')
    await expect(button('Proyectos')).toBeVisible()
    await expect(button('Clientes')).toHaveCount(0)
    await notebookField().fill('zzz')
    await expect(noResults()).toBeVisible()
    await expect(button('Trabajo')).toHaveCount(0)

    // When: Esc, Then: se cierra, con preventDefault, y todo vuelve a como estaba
    await page().evaluate(() =>
      window.addEventListener('keydown', (e) => {
        document.body.dataset.escPrevented = String(e.defaultPrevented)
      })
    )
    await notebookField().press('Escape')
    await expect(notebookField()).toHaveCount(0)
    await expect(page().locator('body')).toHaveAttribute('data-esc-prevented', 'true')
    await expect(noResults()).toHaveCount(0)
    await expect(button('Abrir Trabajo')).toHaveAttribute('aria-expanded', 'false')
    expect(await stored()).toBe(before)

    // When: con Notebooks colapsada se busca y se cierra con la lupa
    await button('Ocultar Notebooks').click()
    const collapsed = await stored()
    await button('Buscar en Notebooks').click()
    await notebookField().fill('diseno')
    await expect(button('Diseño')).toBeVisible()
    await expect(button('Ocultar Notebooks')).toHaveAttribute('aria-expanded', 'true')
    await button('Ocultar Notebooks').click()
    await expect(notebookField()).toHaveCount(0)
    await expect(button('Trabajo')).toHaveCount(0)
    expect(await stored()).toBe(collapsed)
    await button('Buscar en Notebooks').click()
    await notebookField().fill('diseno')
    await button('Buscar en Notebooks').click()

    // Then
    await expect(notebookField()).toHaveCount(0)
    await expect(button('Trabajo')).toHaveCount(0)
    expect(await stored()).toBe(collapsed)

    // When: se elige el subnotebook desde la búsqueda
    await button('Buscar en Notebooks').click()
    await notebookField().fill('diseno')
    await button('Diseño').click()

    // Then: queda seleccionado y el campo sigue abierto
    await expect(page().locator('section h2')).toHaveText('Diseño')
    await expect(button('Diseño')).toHaveAttribute('data-selected', 'true')
    await expect(notebookField()).toHaveValue('diseno')
    await notebookField().press('Escape')
    await expect(button('Mostrar Notebooks')).toHaveAttribute('aria-expanded', 'false')
    await reopen()

    // Then: la sección sigue colapsada y los padres quedaron desplegados
    await expect(button('Mostrar Notebooks')).toHaveAttribute('aria-expanded', 'false')
    await button('Mostrar Notebooks').click()
    await expect(button('Cerrar Trabajo')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Cerrar Clientes')).toHaveAttribute('aria-expanded', 'true')
    await expect(button('Diseño')).toBeVisible()

    // When: en el detalle de un notebook, Then: busca solo en sus descendientes
    await button('Entrar a Trabajo').click()
    await button('Buscar en Notebooks').click()
    await notebookField().fill('diseno')
    await expect(button('Clientes')).toBeVisible()
    await expect(button('Diseño')).toBeVisible()
    await notebookField().fill('proyectos')
    await expect(noResults()).toBeVisible()

    // When: se entra a un resultado, Then: el campo se cierra
    await notebookField().fill('clientes')
    await button('Entrar a Clientes').click()
    await expect(notebookField()).toHaveCount(0)
    await expect(button('Diseño')).toBeVisible()
  })
})

test('la lupa de Etiquetas filtra solo las etiquetas', async () => {
  test.setTimeout(60_000)
  await withApp(async ({ page, button, field, stored }) => {
    const tagField = field('Etiquetas')
    const noResults = page().getByText('Ninguna etiqueta coincide')
    const dot = (): Promise<string | null> =>
      button('laravel').locator('span > span').getAttribute('class')
    const color = await dot()

    // Given: Etiquetas colapsada
    await button('Ocultar Etiquetas').click()
    const collapsed = await stored()

    // When: se abre la lupa, Then: se ven las etiquetas y se filtran al escribir
    await button('Buscar en Etiquetas').click()
    await expect(tagField).toBeFocused()
    await expect(button('todo')).toBeVisible()
    await tagField.fill('LARÁ')
    await expect(button('laravel')).toBeVisible()
    await expect(button('todo')).toHaveCount(0)
    await expect(button('Trabajo')).toBeVisible()
    expect(await dot()).toBe(color)
    await tagField.fill('zzz')
    await expect(noResults).toBeVisible()

    // When: Esc, Then: la sección sigue colapsada y lo guardado igual
    await tagField.press('Escape')
    await expect(tagField).toHaveCount(0)
    await expect(noResults).toHaveCount(0)
    await expect(button('todo')).toHaveCount(0)
    await expect(button('Mostrar Etiquetas')).toHaveAttribute('aria-expanded', 'false')
    expect(await stored()).toBe(collapsed)

    // When: se crea una etiqueta con un filtro puesto, Then: el filtro se cierra y se ve
    await button('Buscar en Etiquetas').click()
    await tagField.fill('zzz')
    await page().getByTitle('Nueva etiqueta').click()
    const name = page().getByRole('textbox', { name: 'Nombre de la etiqueta', exact: true })
    await name.fill('urgente')
    await name.press('Enter')
    await expect(tagField).toHaveCount(0)
    await expect(button('urgente')).toBeVisible()

    // When: una plantilla agrega etiquetas con un filtro puesto, Then: también se ven
    await button('Buscar en Etiquetas').click()
    await tagField.fill('zzz')
    await page().getByTitle('Nuevo notebook', { exact: true }).click()
    const dialog = page().getByRole('dialog')
    await dialog.getByRole('textbox', { name: 'Nombre del notebook', exact: true }).fill('Producto')
    await dialog.getByText('Desarrollo de producto').click()
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(tagField).toHaveCount(0)
    await expect(button('Important')).toBeVisible()
  })
})
