import { useEffect, useState } from 'react'
import { Bell, BellOff, BellRing, CalendarPlus } from 'lucide-react'
import type { Room } from '../contract'
import { calendarReminder, remindersDue } from '../reminders'
import { disablePush, enablePush, pushEnabled, pushSupported } from '../push-client'

export function useIdentity(room: Room) {
  const key = 'syncu:member:' + room.id
  const [id, setId] = useState(() => {
    try { return localStorage.getItem(key) ?? '' } catch { return '' }
  })
  const [temporary, setTemporary] = useState(false)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) setId(event.newValue ?? '')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function select(next: string) {
    setId(next)
    try {
      if (next) localStorage.setItem(key, next)
      else localStorage.removeItem(key)
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }
  return { id, temporary, select }
}

export function ReminderBanner({ room, memberId }: { room: Room; memberId: string }) {
  const [, setDay] = useState(() => new Date().toDateString())
  useEffect(() => {
    let timer: number
    function refresh() {
      const now = new Date()
      setDay(now.toDateString())
      const midnight = new Date(now)
      midnight.setHours(24, 0, 0, 0)
      window.clearTimeout(timer)
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  const tasks = remindersDue(room, memberId)
  if (!tasks.length) return null
  return <aside className="reminder-banner" role="status">
    <BellRing size={20} />
    <div>
      <strong>Mañana {tasks.length === 1 ? 'vence tu tarea' : 'vencen tus tareas'}</strong>
      <ul>{tasks.map(task => <li key={task.id}>{task.title}</li>)}</ul>
    </div>
  </aside>
}

function downloadCalendar(room: Room, memberId: string) {
  const calendar = new Blob([calendarReminder(room, memberId)], { type: 'text/calendar;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(calendar)
  link.download = 'syncu.ics'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function ReminderSettings({ room, identity, live }: {
  room: Room
  identity: ReturnType<typeof useIdentity>
  live: boolean
}) {
  const { id, temporary, select } = identity
  const member = room.members.find(m => m.id === id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = !!id && pushEnabled(room.id, id)
  const canEnable = live && !temporary && pushSupported()
  const hasOpen = member && room.tasks.some(t => t.memberId === member.id && t.status !== 'done')

  async function update(next?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (next !== undefined) {
        // Al revocar el permiso del navegador puede seguir existiendo el registro en el servidor.
        if (id) await disablePush(room.id)
        select(next)
      } else if (active) {
        await disablePush(room.id)
      } else {
        await enablePush(room.id, id)
      }
    } catch (reason) {
      setError(reason instanceof Error && reason.name === 'Error'
        ? reason.message : 'No se pudieron actualizar los avisos. Revisa la conexión y los permisos del navegador.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="modal-body reminders">
    <label>Quién soy
      <select value={member?.id ?? ''} disabled={busy} onChange={event => update(event.target.value)}>
        <option value="">Sin identificar</option>
        {room.members.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}
      </select>
    </label>
    <p>{temporary ? 'El navegador impide guardar tu selección al salir.' : 'Tu selección se guarda en este navegador para este trabajo.'} El tablero te avisará un día antes de que venzan tus tareas abiertas.</p>
    {member && <section>
      <h3>En tu calendario</h3>
      {hasOpen ? <>
        <p>Importa el archivo .ics y revisa los avisos de tu calendario. Incluye una alerta un día antes de cada entrega. Es una copia y no se actualiza con el tablero.</p>
        <button className="btn primary" onClick={() => downloadCalendar(room, id)}>
          <CalendarPlus size={17} />Añadir al calendario
        </button>
      </> : <p>No tienes tareas abiertas para añadir al calendario.</p>}
    </section>}
    {(member || active) && <section>
      <h3>Notificaciones del navegador</h3>
      {active || canEnable ? <>
        <p>{active ? 'Avisos activados para este trabajo.' : 'Recibe avisos de tus tareas aunque el tablero esté cerrado.'}</p>
        <button className="btn" disabled={busy} onClick={() => update()}>
          {active ? <><BellOff size={17} />Desactivar notificaciones</>
            : <><Bell size={17} />Activar notificaciones</>}
        </button>
      </> : <p>Se necesita una sala en línea, un navegador compatible y una conexión segura.</p>}
    </section>}
    {error && <p role="alert">{error}</p>}
  </div>
}
