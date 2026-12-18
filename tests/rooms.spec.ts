import { expect, test } from '@playwright/test'
import { exampleRoom } from './fixture'

test('la API rechaza datos inválidos y conserva cambios ante escrituras simultáneas', async ({ request }) => {
  const room = exampleRoom()
  const path = '/api/rooms/' + room.id
  expect((await request.get(path)).status()).toBe(404)
  expect((await request.put(path, { data: { ...room, members: [] } })).status()).toBe(400)
  const created = await request.put(path, { data: room })
  expect(created.status()).toBe(201)
  const saved = await created.json()
  expect(saved).toEqual({ ...room, version: 1 })

  const edits = await Promise.all(['Primera', 'Segunda'].map(title =>
    request.put(path, { data: { ...saved, title } }),
  ))
  expect(edits.map(response => response.status()).sort()).toEqual([200, 409])
  const winner = edits.find(response => response.ok())!
  const latest = await (await request.get(path)).json()
  expect(latest.version).toBe(2)
  expect(latest).toEqual(await winner.json())
})
