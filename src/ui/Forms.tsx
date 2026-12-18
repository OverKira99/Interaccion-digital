import { useState, type FormEvent } from 'react'
import { Trash2, X } from 'lucide-react'
import type { Room, Status, Task } from '../contract'
import { targetDate, uid } from '../domain'
import { dateLabel, OwnerOptions, StateOptions } from './fields'

interface Actions {
  submit: (room: Room) => void
  close: () => void
  blocked: boolean
}

function entries(text: string) {
  return text.split('\n').map(s => s.trim()).filter(Boolean)
}

export function RoomForm({ room, submit, close, blocked }: Actions & { room?: Room }) {
  const [members, setMembers] = useState(room?.members ?? [])
  const [due, setDue] = useState(room?.due ?? '')
  const [withTarget, setWithTarget] = useState(!room || !!room.target)
  const [error, setError] = useState('')
  const target = withTarget && due.length === 10 && due >= '0001-01-03' ? targetDate(due) : null
  const unassigned = room?.tasks.filter(t => t.memberId && !members.some(m => m.id === t.memberId)).length
  const adjusted = room?.tasks.filter(t => due && t.due > due).length

  function saveRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const additions = entries(String(data.get('members'))).map(name => ({ id: uid(), name }))
    const team = [...members.map(m => ({ ...m, name: m.name.trim() })), ...additions]
    if (!team.length || team.length > 100 || team.some(m => !m.name || m.name.length > 50)) {
      return setError('Agrega entre 1 y 100 integrantes con nombres de hasta 50 caracteres.')
    }
    if (new Set(team.map(m => m.name.toLowerCase())).size < team.length) {
      return setError('Hay nombres repetidos. Agrega una inicial para distinguirlos.')
    }
    const tasks: Task[] = room
      ? room.tasks.map(t => ({
        ...t, due: t.due > due ? due : t.due,
        memberId: team.some(m => m.id === t.memberId) ? t.memberId : null,
      }))
      : entries(String(data.get('tasks'))).map(title => ({
        id: uid(), title, memberId: null, status: 'pending', due: target ?? due,
      }))
    if (tasks.length > 500 || tasks.some(task => task.title.length > 120)) {
      return setError('Puedes crear hasta 500 tareas de 120 caracteres cada una.')
    }
    setError('')
    submit({
      id: room?.id ?? uid(), version: room?.version ?? 0,
      title: String(data.get('title')).trim(), subject: String(data.get('subject')).trim(),
      due, target, members: team, tasks,
    })
  }

  return <form className="modal-body" onSubmit={saveRoom}>
    <label>Título del trabajo
      <input name="title" required pattern=".*\S.*" maxLength={120} placeholder="Ej. Análisis de mercado" defaultValue={room?.title} />
    </label>
    <label>Asignatura
      <input name="subject" required pattern=".*\S.*" maxLength={100} placeholder="Ej. Mercadeo" defaultValue={room?.subject} />
    </label>
    <label>Fecha de entrega
      <input type="date" required min="0001-01-03" max="9999-12-31" value={due} onChange={e => setDue(e.target.value)} />
    </label>
    <label className="modal-check">
      <input type="checkbox" checked={withTarget} onChange={e => setWithTarget(e.target.checked)} />
      Meta interna (−2 días){target && ' · ' + dateLabel(target, true)}
    </label>
    {!!adjusted && <p>Las tareas posteriores a la nueva entrega se ajustarán a esa fecha.</p>}
    {room && <div className="member-fields">
      <strong>Integrantes</strong>
      {members.map((member, index) => <div key={member.id}>
        <input aria-label={'Integrante ' + (index + 1)} required pattern=".*\S.*" maxLength={50}
          value={member.name} onChange={e => setMembers(members.map(m => m === member ? { ...m, name: e.target.value } : m))} />
        <button type="button" className="icon-btn" aria-label={'Quitar a ' + member.name}
          onClick={() => setMembers(members.filter(m => m !== member))}><X size={18} /></button>
      </div>)}
      {!!unassigned && <p>Las tareas de quienes salgan del equipo quedarán sin asignar.</p>}
    </div>}
    <label>{room ? 'Agregar integrantes' : 'Integrantes'}
      <textarea name="members" placeholder={'Un nombre por línea\nDaniela\nCamilo'} required={!room} rows={3} />
    </label>
    {!room && <label>Tareas
      <textarea name="tasks" placeholder={'Una tarea por línea\nBuscar fuentes\nPreparar diapositivas'} rows={3} />
    </label>}
    {error && <p role="alert">{error}</p>}
    <div className="modal-actions">
      <button type="button" className="btn" onClick={close}>Cancelar</button>
      <button className="btn primary" disabled={blocked}>{room ? 'Guardar cambios' : 'Crear trabajo'}</button>
    </div>
  </form>
}

export function TaskForm({ room, task, submit, close, blocked }: Actions & {
  room: Room
  task?: Task
}) {
  const [deleting, setDeleting] = useState(false)
  const [ownerId, setOwnerId] = useState(task?.memberId ?? '')
  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (blocked || deleting) return
    const data = new FormData(event.currentTarget)
    const next: Task = {
      ...task,
      id: task?.id ?? uid(),
      title: String(data.get('title')).trim(),
      due: String(data.get('due')),
      memberId: ownerId || null,
      status: data.get('status') as Status,
    }
    submit({ ...room, tasks: task ? room.tasks.map(t => t.id === task.id ? next : t) : [...room.tasks, next] })
  }
  return <form className="modal-body" onSubmit={saveTask}>
    <label>Título de la tarea
      <input name="title" required pattern=".*\S.*" maxLength={120} defaultValue={task?.title} placeholder="Ej. Preparar conclusiones" />
    </label>
    <label>Responsable
      <select name="member" value={ownerId} onChange={e => setOwnerId(e.target.value)}><OwnerOptions members={room.members} /></select>
    </label>
    <div className="task-fields">
      <label>Fecha límite
        <input type="date" name="due" required max={room.due} defaultValue={task?.due ?? room.target ?? room.due} />
      </label>
      <label>Estado
        <select name="status" defaultValue={task?.status ?? 'pending'}><StateOptions /></select>
      </label>
    </div>
    {deleting && task ? <>
      <p>¿Eliminar «{task.title}» del tablero?</p>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={() => setDeleting(false)}>Cancelar</button>
        <button type="button" className="btn danger" disabled={blocked}
          onClick={() => submit({ ...room, tasks: room.tasks.filter(t => t.id !== task.id) })}>Sí, eliminar</button>
      </div>
    </> : <div className="modal-actions">
      {task ? <button type="button" className="btn danger" onClick={() => setDeleting(true)}>
        <Trash2 size={16} />Eliminar
      </button> : <button type="button" className="btn" onClick={close}>Cancelar</button>}
      <button className="btn primary" disabled={blocked}>{task ? 'Guardar cambios' : 'Crear tarea'}</button>
    </div>}
  </form>
}
