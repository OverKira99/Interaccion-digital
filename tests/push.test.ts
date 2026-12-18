import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { generateVAPIDKeys } from 'web-push'
import { createAlerts } from '../server/push'
import { exampleRoom } from './fixture'

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'syncu-push-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const room = exampleRoom()
  room.tasks[0].memberId = 'b'
  room.tasks.forEach(task => { task.due = '2032-02-28' })
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/fake',
    keys: { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString('base64url') },
  }
  const input = { memberId: 'a', timezone: 'America/Bogota', subscription }
  // El transporte siempre se inyecta. Ninguna solicitud abandona las pruebas.
  const create = (send: Parameters<typeof createAlerts>[2]) =>
    createAlerts(dir, id => id === room.id ? room : null, send)
  return { room, input, create }
}

const evening = new Date('2032-02-28T02:55:00Z') // 27 de febrero en Bogotá

test('Web Push avisa el día local anterior una sola vez incluso tras reiniciar', async t => {
  const { room, input, create } = setup(t)
  const sent: string[] = []
  const send = async (_subscription: unknown, payload: string) => { sent.push(payload) }
  const alerts = create(send)
  assert.equal(alerts.put(room.id, input), 204)
  await alerts.run(new Date('2032-02-26T16:00:00Z'))
  assert.equal(sent.length, 0)
  await alerts.run(evening)
  await alerts.run(evening)
  await create(send).run(evening)
  assert.equal(sent.length, 1)
  const payload = JSON.parse(sent[0])
  assert.equal(payload.title, 'SyncU')
  assert.equal(payload.url, '/?sala=' + room.id)
  assert.match(payload.body, /Analizar/)
  assert.doesNotMatch(payload.body, /Exponer|Observar/)
})

test('Web Push respeta la baja y descarta suscripciones caducadas', async t => {
  const { room, input, create } = setup(t)
  let calls = 0
  const alerts = create(async () => {
    calls++
    throw { statusCode: 410 }
  })
  assert.equal(alerts.put(room.id, { ...input, memberId: 'desconocido' }), 400)
  assert.equal(alerts.put(room.id, input), 204)
  assert.equal(alerts.remove(room.id, { endpoint: input.subscription.endpoint }), 204)
  await alerts.run(evening)
  assert.equal(calls, 0)
  assert.equal(alerts.put(room.id, input), 204)
  await alerts.run(evening)
  await alerts.run(evening)
  assert.equal(calls, 1)
})
