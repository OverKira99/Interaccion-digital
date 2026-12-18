import { ECDH } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateVAPIDKeys, type PushSubscription, type RequestOptions, type VapidKeys } from 'web-push'
import type { Room } from '../src/contract'
import { validId } from '../src/domain'

type Sender = (subscription: PushSubscription, payload: string, options: RequestOptions) => Promise<unknown>
interface Alert {
  roomId: string
  memberId: string
  timezone: string
  subscription: PushSubscription
  sent?: { due: string; ids: string[] }
}

function endpointAllowed(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return false
  const url = new URL(value)
  if (url.href !== value || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false
  // web-push usa https.request sin seguir redirecciones.
  if (/^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)) {
    return /^\/w\/?$/.test(url.pathname) && !!url.searchParams.get('token')
  }
  if (url.search) return false
  switch (url.hostname) {
    case 'fcm.googleapis.com': return /^\/(fcm\/send|wp)\/[\w:-]+$/.test(url.pathname)
    case 'updates.push.services.mozilla.com': return /^\/wpush\/v[12]\/[\w=-]+$/.test(url.pathname)
    case 'web.push.apple.com': return /^\/[\w=-]+$/.test(url.pathname)
    default: return false
  }
}

function validSubscription(value: unknown): value is PushSubscription {
  const sub = value as PushSubscription
  if (!endpointAllowed(sub?.endpoint)) return false
  const { auth, p256dh } = sub.keys ?? {}
  if (typeof auth !== 'string' || !/^[\w-]{22}$/.test(auth) ||
      typeof p256dh !== 'string' || !/^[\w-]{87}$/.test(p256dh)) return false
  try {
    ECDH.convertKey(Buffer.from(p256dh, 'base64url'), 'prime256v1')
    return true
  } catch {
    return false
  }
}

function tomorrow(timezone: string, now: Date): string {
  // Primero determina el día del navegador. Suma en UTC para evitar cambios de hora.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone }).formatToParts(now)
  const number = (type: string) => Number(parts.find(p => p.type === type)?.value)
  const date = new Date(Date.UTC(number('year'), number('month') - 1, number('day') + 1))
  return date.toISOString().slice(0, 10)
}

function readPrivate<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    // SyntaxError puede incluir fragmentos del archivo de claves o suscripciones.
    throw new Error('No se pudo leer la configuración privada de avisos.')
  }
}

export function createAlerts(dir: string, readRoom: (id: string) => Room | null, send: Sender) {
  const file = join(dir, 'alerts.json')
  const keyFile = join(dir, 'vapid.json')
  let alerts: Alert[] = existsSync(file) ? readPrivate<Alert[]>(file) : []
  if (!Array.isArray(alerts)) throw new Error('Formato de suscripciones inválido.')
  let keys: VapidKeys | undefined
  const pending = new Set<Alert>()

  function persist(path: string, data: unknown) {
    mkdirSync(dir, { recursive: true })
    const temp = path + '.' + process.pid + '.tmp'
    writeFileSync(temp, JSON.stringify(data), { mode: 0o600 })
    renameSync(temp, path)
  }

  function vapid(): VapidKeys {
    if (keys) return keys
    if (!existsSync(keyFile)) persist(keyFile, generateVAPIDKeys())
    keys = readPrivate<VapidKeys>(keyFile)
    return keys
  }

  function update(next: Alert[]) {
    persist(file, next)
    alerts = next
  }

  function put(roomId: string, input: unknown): number {
    const { memberId, subscription, timezone } = (input ?? {}) as Partial<Alert>
    if (!validId(roomId) || !validSubscription(subscription) ||
        typeof timezone !== 'string' || !timezone || timezone.length > 64) return 400
    try { tomorrow(timezone, new Date()) } catch { return 400 }
    const room = readRoom(roomId)
    if (!room) return 404
    if (!memberId || !room.members.some(m => m.id === memberId)) return 400
    const { endpoint, keys: { auth, p256dh } } = subscription
    const old = alerts.find(a => a.roomId === roomId && a.subscription.endpoint === endpoint)
    if (!old && (alerts.length >= 500 || alerts.filter(a => a.roomId === roomId).length >= 100)) return 429
    if (old && old.memberId === memberId && old.timezone === timezone &&
        old.subscription.keys.auth === auth && old.subscription.keys.p256dh === p256dh) return 204
    update([...alerts.filter(a => a !== old), {
      roomId, memberId, timezone, subscription: { endpoint, keys: { auth, p256dh } },
      sent: old?.memberId === memberId ? old.sent : undefined,
    }])
    return 204
  }

  function remove(roomId: string, input: unknown): number {
    const endpoint = (input as { endpoint?: unknown })?.endpoint
    if (!validId(roomId) || !endpointAllowed(endpoint)) return 400
    const next = alerts.filter(a => a.roomId !== roomId || a.subscription.endpoint !== endpoint)
    if (next.length !== alerts.length) update(next)
    return 204
  }

  async function deliver(alert: Alert, now: Date) {
    const { roomId, memberId, subscription, sent } = alert
    if (!validId(roomId) || !validSubscription(subscription)) return
    const room = readRoom(roomId)
    if (!room?.members.some(m => m.id === memberId)) {
      update(alerts.filter(a => a !== alert))
      return
    }
    const due = tomorrow(alert.timezone, now)
    const seen = new Set(sent?.due === due ? sent.ids : [])
    const tasks = room.tasks.filter(t => t.memberId === memberId && t.status !== 'done' &&
      t.due === due && !seen.has(t.id))
    if (!tasks.length) return
    const body = tasks.length === 1 ? 'Mañana vence ' + tasks[0].title
      : 'Mañana vencen ' + tasks.length + ' tareas de ' + room.title
    const payload = JSON.stringify({ title: 'SyncU', body, url: '/?sala=' + roomId, tag: roomId + '-' + due })
    try {
      await send(subscription, payload, {
        TTL: 3600, timeout: 10000,
        vapidDetails: { ...vapid(), subject: process.env.ENLACE_VAPID_SUBJECT || 'mailto:syncu@example.invalid' },
      })
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode
      if (status === 404 || status === 410) update(alerts.filter(a => a !== alert))
      return
    }
    // Una baja o un cambio de identidad durante el envío debe prevalecer.
    if (!alerts.includes(alert)) return
    for (const task of tasks) seen.add(task.id)
    alert.sent = { due, ids: room.tasks.filter(t => seen.has(t.id)).map(t => t.id) }
    persist(file, alerts)
  }

  async function run(now = new Date()) {
    for (const alert of alerts) {
      if (pending.has(alert) || !alerts.includes(alert)) continue
      pending.add(alert)
      try {
        await deliver(alert, now)
      } catch {
        // Un fallo de lectura o escritura no debe bloquear otras salas ni exponer claves.
        console.warn('SyncU no pudo procesar un recordatorio.')
      } finally {
        pending.delete(alert)
      }
    }
  }

  return { key: () => vapid().publicKey, put, remove, run }
}
