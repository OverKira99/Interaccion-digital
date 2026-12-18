import { assetUrl } from './paths'

const preference = (roomId: string) => 'syncu:push:' + roomId
type Preference = { memberId: string; endpoint: string; pending?: boolean }

function saved(roomId: string): Preference | undefined {
  try {
    return JSON.parse(localStorage.getItem(preference(roomId)) || 'null') || undefined
  } catch {
    return undefined
  }
}

export function pushSupported(): boolean {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function pushEnabled(roomId: string, memberId: string): boolean {
  const pref = saved(roomId)
  return pushSupported() && Notification.permission === 'granted' && pref?.memberId === memberId && !pref.pending
}

export async function enablePush(roomId: string, memberId: string): Promise<void> {
  if (!pushSupported() || await Notification.requestPermission() !== 'granted') {
    throw new Error('Para recibir avisos del sistema, permite las notificaciones en tu navegador.')
  }
  const key = await fetch(assetUrl('api/alerts/key'), { cache: 'no-store' })
  if (!key.ok) throw new Error('El servidor de avisos no está disponible.')
  const { publicKey } = await key.json() as { publicKey: string }
  const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  await navigator.serviceWorker.register(assetUrl('sw.js'))
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription() ??
    await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
  // Guarda cómo cancelar antes del alta, incluso si se pierde la respuesta.
  const preferenceKey = preference(roomId)
  const record = { memberId, endpoint: subscription.endpoint }
  try {
    localStorage.setItem(preferenceKey, JSON.stringify({ ...record, pending: true }))
  } catch {
    throw new Error('El navegador debe permitir guardar la configuración para activar los avisos.')
  }
  const response = await fetch(assetUrl('api/alerts/' + roomId), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberId, subscription, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  })
  if (!response.ok) throw new Error('No se pudieron activar los avisos. Vuelve a intentarlo.')
  localStorage.setItem(preferenceKey, JSON.stringify(record))
}

export async function disablePush(roomId: string): Promise<void> {
  const subscription = saved(roomId)
  if (!subscription) return
  const response = await fetch(assetUrl('api/alerts/' + roomId), {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  })
  if (!response.ok) throw new Error('No se pudieron desactivar los avisos. Revisa la conexión.')
  localStorage.removeItem(preference(roomId))
}
