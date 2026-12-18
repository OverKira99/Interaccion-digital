import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { exampleRoom } from './fixture'

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, timezoneId: 'America/Bogota' })

test('SyncU muestra solo los avisos propios, recuerda la identidad y descarga el calendario', async ({ page, request }) => {
  const room = exampleRoom()
  room.tasks[0].memberId = 'b'
  room.tasks.forEach(task => { task.due = '2032-02-28' })
  expect((await request.put('/api/rooms/' + room.id, { data: room })).status()).toBe(201)
  // En Bogotá aún es 27, aunque la fecha UTC ya cambió al 28.
  await page.clock.setFixedTime(new Date('2032-02-28T02:55:00Z'))
  await page.goto('/?sala=' + room.id)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const banner = page.locator('.reminder-banner[role="status"]')
  await expect(page.getByRole('banner')).toContainText('SyncU')
  await expect(banner).toHaveCount(0)
  await button('Mis avisos').click()
  const identity = page.getByRole('combobox', { name: 'Quién soy' })
  await identity.selectOption({ label: 'Ana' })
  const downloading = page.waitForEvent('download')
  await button('Añadir al calendario').click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/\.ics$/i)
  const calendar = await readFile(await download.path(), 'utf8')
  expect(calendar).toContain('TRIGGER:-P1D')
  expect(calendar).toContain('Analizar')
  expect(calendar).not.toMatch(/Exponer|Observar/)
  await button('Cerrar').click()
  await expect(banner).toContainText(/mañana/i)
  await expect(banner).toContainText('Analizar')
  await expect(banner).not.toContainText(/Exponer|Observar/)
  await page.reload()
  await expect(banner).toContainText('Analizar')
  await button('Mis avisos').click()
  await expect(identity).toHaveValue('a')
  await button('Cerrar').click()
  const edit = button('Editar tarea Analizar')
  await expect(edit.locator('svg.lucide-pencil')).toBeVisible()
  await edit.click()
  await expect(page.getByLabel('Título de la tarea')).toHaveValue('Analizar')
  await button('Cerrar').click()
  await page.getByLabel('Estado de Analizar').selectOption('done')
  await expect(banner).toHaveCount(0)
})

async function openMockAlerts(page: Page, denyFirst = false) {
  // Aislar el permiso, la suscripción y todos los endpoints de avisos.
  const endpoint = 'https://example.invalid/solo-pruebas'
  await page.addInitScript(({ endpoint, denyFirst }) => {
    const notifications = {
      permission: 'default',
      requestPermission: async () => {
        notifications.permission = denyFirst && notifications.permission === 'default' ? 'denied' : 'granted'
        return notifications.permission
      },
    }
    const pushManager = { getSubscription: async () => null, subscribe: async () => ({ endpoint }) }
    const registration = { pushManager }
    Object.defineProperty(window, 'Notification', { value: notifications })
    Object.defineProperty(window, 'PushManager', { value: class {} })
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: async () => registration, ready: Promise.resolve(registration) },
    })
  }, { endpoint, denyFirst })
  const writes: unknown[] = []
  await page.route('**/api/alerts/**', route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { publicKey: 'AQID' } })
    writes.push({ method: request.method(), body: request.postDataJSON() })
    return route.fulfill({ status: 204 })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar ejemplo interactivo' }).first().click()
  await page.getByRole('button', { name: 'Mis avisos' }).click()
  const identity = page.getByRole('combobox', { name: 'Quién soy' })
  await identity.selectOption({ index: 1 })
  const memberId = await identity.inputValue()
  const enable = page.getByRole('button', { name: 'Activar notificaciones', exact: true })
  return { memberId, identity, enable, writes, endpoint }
}

test('si falla el almacenamiento de avisos, no se registra el alta en el servidor', async ({ page }) => {
  const { enable, writes } = await openMockAlerts(page)
  await page.evaluate(() => {
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('syncu:push')) throw new DOMException('Sin espacio', 'QuotaExceededError')
      save.call(this, key, value)
    }
  })
  await enable.click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/guardar la configuración/)
  await expect(enable).toBeEnabled()
  expect(writes).toEqual([])
})

test('la suscripción requiere autorización y se cancela al cambiar de integrante', async ({ page }) => {
  const { enable, writes, identity, memberId, endpoint } = await openMockAlerts(page, true)
  await enable.click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  expect(writes).toEqual([])
  await enable.click()
  await expect(page.getByRole('button', { name: 'Desactivar notificaciones' })).toBeVisible()
  expect(writes).toEqual([{ method: 'PUT', body: { memberId, subscription: { endpoint }, timezone: 'America/Bogota' } }])
  await identity.selectOption({ index: 2 })
  await expect(enable).toBeVisible()
  expect(writes[1]).toEqual({ method: 'DELETE', body: { endpoint } })
})
