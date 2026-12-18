import { useEffect, useRef, useState } from 'react'
import { Check, Copy, RotateCw, Share2, Shuffle, X } from 'lucide-react'
import type { Room, Task } from '../contract'
import { distribute } from '../domain'
import { RoomForm, TaskForm } from './Forms'
import { TaskDetails } from './TaskDetails'
import { dateLabel } from './fields'
import { ReminderSettings, type useIdentity } from './Reminders'

export type Panel =
  | { kind: 'newRoom' | 'rooms' | 'share' | 'reminders' }
  | { kind: 'summary'; text: string }
  | { kind: 'editRoom' | 'shuffle'; snapshot: Room }
  | { kind: 'comments' | 'subtasks'; snapshot: Room; task: Task }
  | { kind: 'task'; snapshot: Room; task?: Task }

interface DialogProps {
  panel: Panel
  identity: ReturnType<typeof useIdentity>
  room: Room
  rooms: Room[]
  live: boolean
  offline?: boolean
  busy: boolean
  open: (id: string) => void
  save: (room: Room) => Promise<boolean>
  close: () => void
  notify: (message: string) => void
}

function Share({ room, live, offline, close, notify }: Pick<DialogProps, 'room' | 'live' | 'offline' | 'close' | 'notify'>) {
  const link = new URL('?sala=' + room.id, location.href).href
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const field = useRef<HTMLInputElement>(null)
  const [manual, setManual] = useState(false)

  async function share(native: boolean) {
    try {
      if (native) await navigator.share({ title: room.title, url: link })
      else await navigator.clipboard.writeText(link)
      close()
      if (!native) notify('Enlace copiado')
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setManual(true)
      field.current?.select()
    }
  }

  return <div className="modal-body">
    {offline && <p role="alert">Sin conexión al servidor. El enlace abrirá la sala cuando el servidor esté disponible.</p>}
    <p>{live || offline ? 'Cualquier persona con este enlace y acceso al servidor puede editar el trabajo.'
      : 'Este trabajo está guardado localmente. El enlace solo funciona en este navegador.'}</p>
    {live && localHost && <p>Para usar el enlace en otro dispositivo, abre esta sala desde la dirección de red del servidor antes de copiarlo.</p>}
    <label>Enlace de la sala
      <input ref={field} readOnly value={link} onFocus={e => e.target.select()} />
    </label>
    {manual && <p role="status">Copia el enlace seleccionado desde el menú del navegador.</p>}
    <div className="modal-actions">
      {live && typeof navigator.share === 'function' && <button className="btn" onClick={() => share(true)}>
        <Share2 size={16} />Compartir con…
      </button>}
      <button className="btn primary" onClick={() => share(false)}><Copy size={16} />Copiar enlace</button>
    </div>
  </div>
}

function ShufflePreview({ room, submit, blocked }: { room: Room; submit: (next: Room) => void; blocked: boolean }) {
  const [draw, setDraw] = useState(() => distribute(room))
  const [spin, setSpin] = useState(0)
  return <div className="modal-body">
    <p>Se repartirán las tareas pendientes según la carga de cada integrante. Las que están en proceso o listas conservan su responsable.</p>
    <div className="draw" key={spin} aria-live="polite">
      <div className="draw-icon"><Shuffle size={23} /></div>
      {draw.tasks.filter(t => t.status === 'pending').map(task => (
        <div className="draw-row" key={task.id}>
          <span>{task.title}</span><strong>{room.members.find(m => m.id === task.memberId)?.name}</strong>
        </div>
      ))}
    </div>
    <div className="modal-actions">
      <button className="btn" disabled={blocked} onClick={() => {
        setDraw(distribute(room))
        setSpin(spin + 1)
      }}><RotateCw size={16} />Volver a girar</button>
      <button className="btn primary" disabled={blocked} onClick={() => submit(draw)}>Confirmar reparto</button>
    </div>
  </div>
}

export function BoardDialog(props: DialogProps) {
  const { room, rooms, busy, panel, open, close, save } = props
  const ref = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)
  const stale = 'snapshot' in panel && panel.snapshot.version !== room.version
  const disconnected = 'snapshot' in panel && !!props.offline
  const title = {
    newRoom: 'Nuevo trabajo', editRoom: 'Editar trabajo', share: 'Compartir trabajo',
    rooms: 'Mis trabajos', summary: 'Copiar resumen', shuffle: 'Repartir al azar', reminders: 'Mis avisos',
    comments: 'Comentarios', subtasks: 'Subtareas',
    task: panel.kind === 'task' && panel.task ? 'Editar tarea' : 'Nueva tarea',
  }[panel.kind]
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  async function submit(next: Room) {
    if (busy || stale || disconnected) return
    setFailed(false)
    if (await save(next)) close()
    else setFailed(true)
  }
  const actions = { submit, close, blocked: busy || stale || disconnected }

  return <dialog ref={ref} className="modal" aria-labelledby="dialog-title"
    onCancel={e => { e.preventDefault(); if (!busy) close() }}>
    <div className="modal-header">
      <h2 id="dialog-title">{title}</h2>
      <button className="icon-btn" disabled={busy} onClick={close} aria-label="Cerrar"><X size={20} /></button>
    </div>
    {panel.kind === 'rooms' && <div className="modal-body room-list">
      {rooms.map(item => <button key={item.id} aria-current={room.id === item.id}
        onClick={() => { close(); open(item.id) }}>
        <span>{item.title}<small>{item.subject} · {dateLabel(item.due, true)}</small></span>
        {item.id === room.id && <Check size={19} />}
      </button>)}
    </div>}
    {panel.kind === 'summary' && <div className="modal-body">
      <p>Selecciona el resumen y usa la opción de copiar del navegador.</p>
      <textarea aria-label="Resumen del equipo" rows={10} readOnly onFocus={e => e.target.select()} value={panel.text} />
    </div>}
    {panel.kind === 'share' && <Share {...props} />}
    {panel.kind === 'reminders' && <ReminderSettings {...props} />}
    {panel.kind === 'newRoom' && <RoomForm {...actions} />}
    {panel.kind === 'editRoom' && <RoomForm {...actions} room={panel.snapshot} />}
    {panel.kind === 'task' && <TaskForm {...actions} room={panel.snapshot} task={panel.task} />}
    {(panel.kind === 'comments' || panel.kind === 'subtasks') &&
      <TaskDetails {...actions} panel={panel.kind} room={panel.snapshot} task={panel.task} identityId={props.identity.id} />}
    {panel.kind === 'shuffle' && <ShufflePreview {...actions} room={panel.snapshot} />}
    {(stale || failed || disconnected) && <p className="modal-alert" role="alert">{stale
      ? 'El equipo actualizó el trabajo. Cierra esta ventana y revisa los cambios antes de continuar.'
      : disconnected ? 'Sin conexión al servidor. Podrás guardar al recuperar la conexión.'
      : 'No pudimos guardar. Comprueba tu conexión y vuelve a intentarlo.'}</p>}
  </dialog>
}
