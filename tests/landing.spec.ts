import { expect, test, type Page } from '@playwright/test'

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  expect(overflow).toBe(false)
}

test('la raíz muestra la landing en escritorio y móvil sin desbordamiento, y permite volver desde el tablero', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Coordina entregas en grupo/ })).toBeVisible()
  await checkWidth(page)

  await page.setViewportSize({ width: 360, height: 740 })
  await checkWidth(page)

  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()
  await expect(page).toHaveURL(/\?sala=[a-f0-9]{32}$/)
  await expect(page.getByRole('heading', { name: 'Estrategia de redes sociales' })).toBeVisible()

  await page.getByRole('button', { name: 'Inicio de SyncU' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Tus trabajos recientes' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Estrategia de redes sociales/ })).toBeVisible()
})

test('permite crear un trabajo desde la landing y retomarlo al volver a la raíz', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Crear nuevo trabajo' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/Título del trabajo/).fill('Prototipo interactivo')
  await dialog.getByLabel(/Asignatura/).fill('Interacción digital')
  await dialog.getByLabel(/Fecha de entrega/).fill('2032-05-14')
  await dialog.getByLabel(/Integrantes/).fill('Camila\nTomás')
  await dialog.getByLabel(/Tareas/).fill('Diseñar flujo\nValidar vistas')
  await dialog.getByRole('button', { name: 'Crear trabajo', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Prototipo interactivo' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(2)

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Tus trabajos recientes' })).toBeVisible()
  await page.getByRole('button', { name: /Prototipo interactivo/ }).click()
  await expect(page.getByRole('heading', { name: 'Prototipo interactivo' })).toBeVisible()
})

test('en modo estático tipo GitHub Pages funciona la landing, el tablero y la persistencia local', async ({ page }) => {
  await page.route('**/api/rooms/**', route =>
    route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html></html>' }),
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Coordina entregas en grupo/ })).toBeVisible()
  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()

  await expect(page.getByText('Guardado en este navegador')).toBeVisible()
  const firstStatus = page.getByLabel(/^Estado de /).first()
  const nextStatus = (await firstStatus.inputValue()) === 'pending' ? 'doing' : 'pending'
  await firstStatus.selectOption(nextStatus)
  await expect(firstStatus).toHaveValue(nextStatus)

  await page.reload()
  await expect(firstStatus).toHaveValue(nextStatus)
  await page.getByRole('button', { name: 'Inicio de SyncU' }).click()
  await expect(page.getByRole('heading', { name: 'Tus trabajos recientes' })).toBeVisible()
})
