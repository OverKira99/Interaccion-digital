import type { Room, RoomStore } from './contract'
import { validId, validRoom, validTaskTransition } from './domain'
import { assetUrl } from './paths'

interface Entry {
  room: Room
  mode: 'local' | 'live'
}

const prefix = 'enlaceclaro:room:'
const lastKey = 'enlaceclaro:last'
const conflict = 'El equipo actualizó el trabajo. Revisa los cambios e intenta de nuevo.'
const invalidChange = 'Revisa el responsable, los comentarios y las subtareas antes de guardar.'
const unavailable = 'No se pudo contactar con la sala. Revisa la conexión e intenta de nuevo.'
const memory = new Map<string, Entry>()
const offline = new Set<string>()
let lastOpened: string | undefined

function mode(id: string) {
  if (offline.has(id)) return 'offline'
  return cached(id)?.mode ?? 'local'
}

function cached(id: string): Entry | undefined {
  const fallback = memory.get(id)
  try {
    const entry = JSON.parse(localStorage.getItem(prefix + id) ?? 'null')
    if (validRoom(entry?.room) && entry.room.id === id &&
        (entry.mode === 'local' || entry.mode === 'live') &&
        entry.room.version >= (fallback?.room.version ?? 0)) return entry
  } catch {
    // Una entrada dañada o almacenamiento bloqueado no debe impedir leer la API.
  }
  return fallback
}

function remember(room: Room, mode: Entry['mode']): Room {
  const previous = cached(room.id)
  if (previous && previous.room.version >= room.version) return previous.room
  const entry = { room, mode }
  try {
    localStorage.setItem(prefix + room.id, JSON.stringify(entry))
  } catch {
    if (mode === 'local') throw new Error('No hay espacio o permiso para guardar en este navegador.')
  }
  memory.set(room.id, entry)
  return room
}

async function request(id: string, room?: Room): Promise<Response | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(assetUrl('api/rooms/' + id), {
      signal: controller.signal, cache: 'no-store',
      method: room ? 'PUT' : 'GET',
      headers: room ? { 'Content-Type': 'application/json' } : {},
      body: room ? JSON.stringify(room) : undefined,
    })
    if (response.headers.get('X-EnlaceClaro') !== '1') {
      // Solo una respuesta propia de alojamiento estático permite crear sin API.
      const html = response.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() === 'text/html'
      if (response.status === 404 || response.status === 405 || (response.status === 200 && html)) return null
      throw new Error(unavailable)
    }
    if (!id && !response.ok) throw new Error(unavailable)
    return response
  } catch {
    throw new Error(unavailable)
  } finally {
    clearTimeout(timeout)
  }
}

async function readLive(id: string, response: Response): Promise<Room> {
  if (response.status === 409) throw new Error(conflict)
  if (response.status === 400) throw new Error(invalidChange)
  if (response.status === 413) throw new Error('El trabajo supera el límite de 512 KiB del servidor.')
  if (!response.ok) throw new Error(unavailable)
  const room: unknown = await response.json()
  if (!validRoom(room) || room.id !== id) throw new Error('La respuesta de la sala no es válida.')
  return remember(room, 'live')
}

async function load(id: string): Promise<Room | null> {
  if (!validId(id)) return null
  const entry = cached(id)
  if (entry?.mode === 'local') return entry.room
  try {
    const response = await request(id)
    if (!response || response.status === 404) {
      if (entry) offline.add(id)
      return response ? null : entry?.room ?? null
    }
    const room = await readLive(id, response)
    offline.delete(id)
    return room
  } catch (error) {
    if (!entry) throw error
    offline.add(id)
    return entry.room
  }
}

function saveLocal(room: Room): Room {
  const current = cached(room.id)
  if (current?.mode === 'live' || (current?.room.version ?? 0) !== room.version) throw new Error(conflict)
  if (!validTaskTransition(current?.room ?? null, room)) throw new Error(invalidChange)
  return remember({ ...room, version: room.version + 1 }, 'local')
}

async function save(room: Room): Promise<Room> {
  if (!validRoom(room)) throw new Error('Revisa las fechas, integrantes y tareas del trabajo.')
  const entry = cached(room.id)
  // Una sala ya compartida nunca pasa a escritura local ante un corte de red.
  const local = entry?.mode === 'local' ||
    (!entry && room.version === 0 && await request('') === null)
  if (local) {
    if (globalThis.navigator?.locks) {
      return navigator.locks.request(prefix + room.id, () => saveLocal(room))
    }
    return saveLocal(room)
  }
  const response = await request(room.id, room)
  if (!response) throw new Error(unavailable)
  return readLive(room.id, response)
}

function subscribe(id: string, receive: (room: Room) => void) {
  const initial = cached(id)
  // Solo una apertura intencional cambia el inicio, nunca el sondeo de fondo.
  if (initial) {
    lastOpened = id
    try {
      localStorage.setItem(lastKey, id)
    } catch {
      // Queda en memoria si el navegador no acepta escrituras.
    }
  }
  let version = initial?.room.version ?? 0
  let previousMode = mode(id)
  let stopped = false
  let busy = false
  function deliver(room?: Room | null) {
    if (stopped || !room || room.version < version) return
    const currentMode = mode(id)
    if (room.version === version && currentMode === previousMode) return
    version = room.version
    previousMode = currentMode
    receive({ ...room })
  }
  function onStorage(event: StorageEvent) {
    if (event.key === prefix + id) deliver(cached(id)?.room)
  }
  async function refresh() {
    if (busy) return
    busy = true
    const room = await load(id).catch(() => null)
    busy = false
    deliver(room ?? cached(id)?.room)
  }
  window.addEventListener('storage', onStorage)
  const timer = initial?.mode === 'local' ? undefined : window.setInterval(refresh, 1500)
  return () => {
    stopped = true
    window.removeEventListener('storage', onStorage)
    window.clearInterval(timer)
  }
}

function list(): Room[] {
  const ids = new Set(memory.keys())
  let first = lastOpened
  try {
    first = localStorage.getItem(lastKey) ?? first
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) ids.add(key.slice(prefix.length))
    }
  } catch {
    // Si el navegador bloquea localStorage todavía quedan las salas de esta sesión.
  }
  const rooms = [...ids].flatMap(id => cached(id)?.room ?? [])
  const index = rooms.findIndex(room => room.id === first)
  if (index > 0) rooms.unshift(...rooms.splice(index, 1))
  return rooms
}

export const store: RoomStore = { load, save, subscribe, list, mode }
