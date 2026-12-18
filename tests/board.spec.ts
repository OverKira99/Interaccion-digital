import { expect, test, type Page } from '@playwright/test'
import { exampleRoom } from './fixture'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  expect(overflow).toBe(false)
}

test.describe('Celular', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

  test('creación, reparto justo, semáforo, resumen y enlace entre navegadores', async ({ page, browser }) => {
    // Capturar solo la escritura de esta página y preservar el portapapeles del equipo.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text: string) => sessionStorage.setItem('clipboard', text) },
      })
    })
    const copied = () => page.evaluate(() => sessionStorage.getItem('clipboard'))
    await page.goto('/')
    await checkWidth(page)
    await page.getByRole('button', { name: 'Crear nuevo trabajo' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Título del trabajo/).fill('Salida de campo')
    await dialog.getByLabel(/Asignatura/).fill('Ecología')
    await dialog.getByLabel(/Fecha de entrega/).fill('2032-03-02')
    await dialog.getByLabel(/Integrantes/).fill('Sol\nLeo')
    await dialog.getByLabel(/Tareas/).fill('Mapear\nClasificar\nPresentar')
    await checkWidth(page)
    await button(page, 'Crear trabajo').click()
    await expect(page.getByRole('heading', { name: 'Salida de campo' })).toBeVisible()
    await expect(page.getByRole('article')).toHaveCount(3)
    await checkWidth(page)

    await button(page, 'Nueva tarea').click()
    await dialog.getByLabel(/Título de la tarea/).fill('Analizar')
    await dialog.getByLabel(/Responsable/).selectOption({ label: 'Sol' })
    await dialog.getByLabel(/Fecha límite/).fill('2032-02-28')
    await button(page, 'Crear tarea').click()
    await expect(page.getByLabel('Responsable de Analizar').locator('option:checked')).toHaveText('Sol')
    await button(page, 'Repartir al azar').click()
    await button(page, 'Confirmar reparto').click()
    await expect(dialog).toBeHidden()
    const assigned = await page.getByLabel(/^Responsable de /).locator('option:checked').allTextContents()
    expect(assigned.sort()).toEqual(['Leo', 'Leo', 'Sol', 'Sol'])

    const status = page.getByLabel('Estado de Mapear')
    await expect(status).toHaveValue('pending')
    await status.selectOption('doing')
    await expect(status).toHaveValue('doing')
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Tus trabajos recientes' })).toBeVisible()
    await page.getByRole('button', { name: /Salida de campo/ }).click()
    await expect(status).toHaveValue('doing')
    await button(page, 'Compartir').click()
    const link = await dialog.getByLabel('Enlace de la sala').inputValue()
    expect(link).toMatch(/\?sala=[a-f0-9]{32}$/)
    expect(link).toBe(page.url())
    await button(page, 'Copiar enlace').click()
    await expect.poll(copied).toBe(link)
    await expect(dialog).toBeHidden()

    const other = await browser.newPage()
    try {
      await other.goto(link)
      await expect(other.getByLabel('Estado de Mapear')).toHaveValue('doing')
      await other.getByLabel('Estado de Mapear').selectOption('done')
      await expect(status).toHaveValue('done', { timeout: 8000 })
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
      await button(page, 'Copiar resumen').click()
      await expect.poll(copied).toContain('Salida de campo')
      for (const text of ['02/03/2032', '29/02/2032', '28/02/2032', 'Mapear', 'Listo', '1 de 4']) {
        expect(await copied()).toContain(text)
      }
    } finally {
      await other.close()
    }
  })
})

test('escritorio sin API conserva los cambios en localStorage y sincroniza pestañas', async ({ page, context }) => {
  await context.route('**/api/rooms/**', route => route.fulfill({ status: 404, body: '' }))
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()
  await expect(page.getByText('Guardado en este navegador')).toBeVisible()
  await checkWidth(page)
  const tab = await context.newPage()
  await tab.goto(page.url())
  const status = tab.getByLabel(/^Estado de /).first()
  await expect(status).toBeVisible()
  const target = await status.inputValue() === 'pending' ? 'doing' : 'pending'
  await page.getByLabel(/^Estado de /).first().selectOption(target)
  await expect(status).toHaveValue(target)
  await tab.reload()
  await expect(status).toHaveValue(target)
  expect(await tab.evaluate(() => localStorage.length)).toBeGreaterThan(0)
  await button(page, 'Copiar resumen').click()
  await expect(page.getByLabel('Resumen del equipo')).toHaveValue(/Entrega/)
})

test('un corte de la API conserva la sala en pantalla y la reconexión restablece el estado', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()
  await expect(page).toHaveURL(/\?sala=[a-f0-9]{32}$/)
  const live = page.getByText('Sincronización en vivo')
  await expect(live).toBeVisible()
  const url = page.url()
  await page.route('**/api/rooms/**', route => route.abort())
  await expect(page.locator('footer')).toContainText(/sin conexión/i, { timeout: 8000 })
  await expect(page.getByRole('progressbar')).toBeVisible()
  await page.unroute('**/api/rooms/**')
  await expect(live).toBeVisible({ timeout: 8000 })
  expect(page.url()).toBe(url)
})

test('crear con el sondeo inicial interrumpido conserva el formulario para reintentar en vivo', async ({ page, browser }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()
  await expect(page).toHaveURL(/\?sala=[a-f0-9]{32}$/)
  await expect(page.getByText('Sincronización en vivo')).toBeVisible()
  const original = page.url()
  await button(page, 'Nuevo trabajo').click()
  const dialog = page.getByRole('dialog')
  const title = 'Estudio de suelos'
  await dialog.getByLabel(/Título del trabajo/).fill(title)
  await dialog.getByLabel(/Asignatura/).fill('Geología')
  await dialog.getByLabel(/Fecha de entrega/).fill('2032-04-20')
  await dialog.getByLabel(/Integrantes/).fill('Iris\nLuis')
  await dialog.getByLabel(/Tareas/).fill('Tomar muestras')

  await page.route('**/api/rooms/', route => route.abort())
  await button(page, 'Crear trabajo').click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  expect(page.url()).toBe(original)
  await expect(dialog.getByLabel(/Título del trabajo/)).toHaveValue(title)
  await expect(dialog.getByLabel(/Integrantes/)).toHaveValue('Iris\nLuis')
  await page.unroute('**/api/rooms/')
  await button(page, 'Crear trabajo').click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  const other = await browser.newPage()
  try {
    await other.goto(page.url())
    await expect(other.getByRole('heading', { name: title })).toBeVisible()
    await expect(other.getByLabel('Estado de Tomar muestras')).toHaveValue('pending')
  } finally {
    await other.close()
  }
})

test('editar integrantes libera sus tareas y permite quitar la meta interna', async ({ page, request }) => {
  const room = exampleRoom()
  const path = '/api/rooms/' + room.id
  expect((await request.put(path, { data: room })).status()).toBe(201)
  await page.goto('/?sala=' + room.id)
  await button(page, 'Editar integrantes').click()
  await page.getByRole('checkbox', { name: /Meta interna/ }).uncheck()
  await button(page, 'Quitar a Ana').click()
  await button(page, 'Guardar cambios').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByLabel('Responsable de Analizar')).toHaveValue('')
  await page.getByLabel('Responsable de Analizar').selectOption({ label: 'Caro' })
  await expect(page.getByLabel('Responsable de Analizar')).toHaveValue('c')
  const latest = await (await request.get(path)).json()
  expect(latest.target).toBeNull()
  expect(latest.tasks[1].memberId).toBeNull()
  expect(latest.tasks[2]).toEqual({ ...room.tasks[2], memberId: 'c' })
})

test('un enlace desconocido muestra un error recuperable sin crear la sala', async ({ page, request }) => {
  const { id } = exampleRoom()
  await page.goto('/?sala=' + id)
  await expect(page.getByRole('alert')).toBeVisible()
  expect((await request.get('/api/rooms/' + id)).status()).toBe(404)
  await page.getByRole('link', { name: 'Ir al inicio' }).click()
  await expect(page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first()).toBeVisible()
})
