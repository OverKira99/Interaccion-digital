import { expect, test, type Page } from '@playwright/test'
import { exampleRoom } from './fixture'

test('la API protege la autoría y evita sobrescribir el historial o perder subtareas', async ({ request }) => {
  const room = exampleRoom()
  const path = '/api/rooms/' + room.id
  const put = async () => (await request.put(path, { data: room })).status()
  expect(await put()).toBe(201)
  room.version++
  const task = room.tasks[2]
  const comment = { id: 'c1', authorId: 'a', authorName: 'Ana', text: 'Informe listo', createdAt: new Date().toISOString() }
  task.comments = [{ ...comment, authorId: 'b', authorName: 'Beto' }]
  expect(await put()).toBe(400)
  task.memberId = 'b'
  expect(await put()).toBe(400)
  task.memberId = 'a'
  task.comments = [{ ...comment, authorName: 'Beto' }]
  expect(await put()).toBe(400)
  task.comments = [comment]
  task.subtasks = [{ id: 's1', title: 'Verificar cifras', done: true }]
  expect(await put()).toBe(200)
  room.version++
  const saved = structuredClone(room)
  task.comments = [{ ...comment, text: 'Reescrito' }]
  expect(await put()).toBe(400)
  task.comments = []
  expect(await put()).toBe(400)
  task.comments = [comment]
  delete task.subtasks
  expect(await put()).toBe(400)
  expect(await (await request.get(path)).json()).toEqual(saved)
})

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function identify(page: Page, name: string) {
  await button(page, 'Mis avisos').click()
  await page.getByRole('combobox', { name: 'Quién soy' }).selectOption({ label: name })
  await button(page, 'Cerrar').click()
}

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

test('el responsable comenta desde el tablero, el equipo lee y completa subtareas sin perder detalles', async ({ page, browser, request }) => {
  const room = exampleRoom()
  expect((await request.put('/api/rooms/' + room.id, { data: room })).status()).toBe(201)
  await page.goto('/?sala=' + room.id)
  const other = await browser.newPage()
  try {
    await other.goto(page.url())
    await identify(other, 'Beto')
    await identify(page, 'Ana')
    await button(page, 'Editar tarea Analizar').click()
    await page.getByLabel('Título de la tarea').fill('Análisis de suelos')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: /Comentarios|Subtareas/ })).toHaveCount(0)
    await button(page, 'Guardar cambios').click()
    const actions = page.getByRole('group', { name: 'Acciones de Análisis de suelos' })
    await expect(actions.getByRole('button')).toHaveCount(3)

    await button(page, 'Comentarios de Análisis de suelos').click()
    await expect(dialog).toHaveAccessibleName('Comentarios')
    const message = 'Ya subí los resultados del muestreo.'
    await page.getByLabel('Nuevo comentario').fill(message)
    await button(page, 'Guardar cambios').click()

    await button(page, 'Subtareas de Análisis de suelos').click()
    await expect(dialog).toHaveAccessibleName('Subtareas')
    await page.getByLabel('Nueva subtarea').fill('Comparar muestras')
    await button(page, 'Añadir subtarea').click()
    await button(page, 'Guardar cambios').click()
    await expect(dialog).toBeHidden()

    await other.reload()
    await button(other, 'Comentarios de Análisis de suelos').click()
    await expect(other.getByRole('dialog')).toContainText(message)
    await expect(other.getByLabel('Nuevo comentario')).toHaveCount(0)
    await button(other, 'Cerrar').click()
    await button(other, 'Subtareas de Análisis de suelos').click()
    await other.getByRole('checkbox', { name: 'Comparar muestras' }).check()
    await button(other, 'Guardar cambios').click()
    await button(other, 'Editar tarea Análisis de suelos').click()
    await other.getByLabel('Título de la tarea').fill('Análisis final')
    await button(other, 'Guardar cambios').click()
    await expect(button(page, 'Editar tarea Análisis final')).toBeVisible({ timeout: 8000 })
    await page.reload()
    await button(page, 'Comentarios de Análisis final').click()
    await expect(dialog).toContainText(message)
    await expect(page.getByLabel('Nuevo comentario')).toBeVisible()
    await button(page, 'Cerrar').click()
    await button(page, 'Subtareas de Análisis final').click()
    await expect(page.getByRole('checkbox', { name: 'Comparar muestras' })).toBeChecked()
  } finally {
    await other.close()
  }
})
