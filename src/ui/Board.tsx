import { useState } from 'react'
import {
  Bell, BookOpen, CalendarDays, ChartColumn, ChevronDown, FileText,
  Flag, HardDrive, MessageCircle, MessageSquare, PenLine, Pencil, Plus, Presentation,
  Radio, Search, Share2, Shuffle, UserRound, UserRoundPlus, WifiOff,
} from 'lucide-react'
import type { Room, Status, Task } from '../contract'
import { progress, summary } from '../domain'
import { assetUrl } from '../paths'
import { BoardDialog, type Panel } from './Dialogs'
import { Avatar, OwnerOptions, StateOptions, dateLabel, statuses } from './fields'
import { ReminderBanner, useIdentity } from './Reminders'
import './dialogs.css'

interface BoardProps {
  room: Room
  rooms: Room[]
  live: boolean
  offline?: boolean
  busy: boolean
  save: (room: Room) => Promise<boolean>
  open: (id: string) => void
  home: () => void
  notify: (message: string) => void
}

const icons = [FileText, Search, PenLine, ChartColumn, Presentation, BookOpen]

function TaskRow({ room, task, index, busy, edit, details, update }: {
  room: Room
  task: Task
  index: number
  busy: boolean
  details: (kind: 'comments' | 'subtasks') => void
  edit: () => void
  update: (next: Task) => void
}) {
  const owner = room.members.findIndex(member => member.id === task.memberId)
  const Icon = icons[index % icons.length]!
  return (
    <article className="task-grid task-row">
      <button type="button" className="task-title" onClick={edit}>
        <span className={'task-icon color-' + index % 6}><Icon size={19} /></span>
        <span>{task.title}</span>
      </button>
      <label className="owner">
        {owner < 0 ? <span className="avatar"><UserRound size={16} /></span>
          : <Avatar member={room.members[owner]!} index={owner} />}
        <span className="owner-name">{room.members[owner]?.name ?? 'Sin asignar'}</span>
        <ChevronDown size={15} />
        <select aria-label={'Responsable de ' + task.title} disabled={busy}
          value={task.memberId ?? ''} onChange={event => update({ ...task, memberId: event.target.value || null })}>
          <OwnerOptions members={room.members} />
        </select>
      </label>
      <span className="task-date"><CalendarDays size={16} />{dateLabel(task.due)}</span>
      <label className={'status ' + task.status}>
        <span className="dot" />{statuses[task.status]}<ChevronDown size={15} />
        <select aria-label={'Estado de ' + task.title} disabled={busy}
          value={task.status} onChange={event => update({ ...task, status: event.target.value as Status })}>
          <StateOptions />
        </select>
      </label>
      <div className="row-actions" role="group" aria-label={'Acciones de ' + task.title}>
        <button className="icon-btn" title="Comentarios" aria-label={'Comentarios de ' + task.title} onClick={() => details('comments')}>
          <MessageSquare size={17} />
        </button>
        <button className="icon-btn" title="Subtareas" aria-label={'Subtareas de ' + task.title} onClick={() => details('subtasks')}>
          <Plus size={18} />
        </button>
        <button className="icon-btn" title="Editar tarea" aria-label={'Editar tarea ' + task.title} onClick={edit}>
          <Pencil size={16} />
        </button>
      </div>
    </article>
  )
}

export default function Board(props: BoardProps) {
  const { room, save, notify, live, busy, offline } = props
  const [panel, setPanel] = useState<Panel | null>(null)
  const identity = useIdentity(room)
  const { members, tasks } = room
  const percent = progress(room)
  const done = tasks.filter(t => t.status === 'done').length
  const editRoom = () => setPanel({ kind: 'editRoom', snapshot: room })
  const createTask = () => setPanel({ kind: 'task', snapshot: room })

  async function copySummary() {
    const text = summary(room)
    try {
      await navigator.clipboard.writeText(text)
      notify('Resumen copiado')
    } catch {
      setPanel({ kind: 'summary', text })
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="container topbar">
          <button type="button" className="brand" aria-label="Inicio de SyncU" onClick={props.home}>
            <img alt="" src={assetUrl('logo.svg')} /><span>SyncU</span>
          </button>
          <button className="jobs-btn" aria-label="Mis trabajos" onClick={() => setPanel({ kind: 'rooms' })}>
            <span>Mis trabajos</span><ChevronDown size={16} />
          </button>
          <div className="top-actions">
            <button className="btn reminders-btn" aria-label="Mis avisos" onClick={() => setPanel({ kind: 'reminders' })}>
              <Bell size={17} /><span>Mis avisos</span>
            </button>
            <button className="btn new-room" aria-label="Nuevo trabajo" onClick={() => setPanel({ kind: 'newRoom' })}>
              <Plus size={18} /><span>Nuevo trabajo</span>
            </button>
            <button className="btn primary share-btn" aria-label="Compartir" onClick={() => setPanel({ kind: 'share' })}>
              <Share2 size={17} /><span>Compartir</span>
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        <section className="hero">
          <div className="hero-copy">
            <div className="subject"><BookOpen size={17} />{room.subject}</div>
            <div className="title-row">
              <h1>{room.title}</h1>
              <button className="icon-btn" aria-label="Editar trabajo" onClick={editRoom}><Pencil size={17} /></button>
            </div>
            <div className="dates">
              <span><CalendarDays size={17} /><b>Entrega</b> {dateLabel(room.due, true)}</span>
              {room.target && <span><Flag size={17} /><b>Meta interna</b> {dateLabel(room.target, true)}</span>}
            </div>
            <button className="team" onClick={editRoom} aria-label="Editar integrantes">
              <span className="avatars">
                {members.slice(0, 5).map((member, index) => <Avatar key={member.id} member={member} index={index} />)}
              </span>
              <span>{members.length} {members.length === 1 ? 'integrante' : 'integrantes'}</span>
              <UserRoundPlus size={17} />
            </button>
          </div>
          <img className="hero-art" alt="" src={assetUrl('hero.svg')} />
        </section>
        {identity.id && <ReminderBanner room={room} memberId={identity.id} />}
        <section className="progress-card">
          <div className="progress-info">
            <div className="progress-heading"><h2>Progreso del equipo</h2><strong>{percent}%</strong></div>
            <div className="progress-track" role="progressbar" aria-label="Progreso del equipo" aria-valuenow={percent}>
              <span style={{ width: percent + '%' }} />
            </div>
            <p>{done} de {tasks.length} {tasks.length === 1 ? 'tarea lista' : 'tareas listas'}</p>
          </div>
          <button className="btn summary-btn" onClick={copySummary}>
            <MessageCircle size={18} /><span>Copiar resumen</span>
          </button>
        </section>
        <section className="tasks">
          <div className="tasks-heading">
            <div className="tasks-title"><h2>Tareas</h2><span className="count">{tasks.length}</span></div>
            <div className="task-actions">
              <button className="btn shuffle-btn" aria-label="Repartir al azar"
                disabled={busy || !tasks.some(t => t.status === 'pending')}
                onClick={() => setPanel({ kind: 'shuffle', snapshot: room })}>
                <Shuffle size={18} /><span>Repartir al azar</span>
              </button>
              <button className="btn primary add-task" aria-label="Nueva tarea" disabled={tasks.length >= 500} onClick={createTask}>
                <Plus size={19} /><span>Nueva tarea</span>
              </button>
            </div>
          </div>
          {tasks.length ? <div className="task-list">
            <div className="task-grid table-heading" aria-hidden="true">
              <span>Tarea</span><span>Responsable</span><span>Fecha límite</span><span>Estado</span>
            </div>
            {tasks.map((task, index) => (
              <TaskRow key={task.id} {...{ room, task, index }} busy={busy || !!offline}
                details={kind => setPanel({ kind, snapshot: room, task })}
                edit={() => setPanel({ kind: 'task', snapshot: room, task })}
                update={next => void save({ ...room, tasks: tasks.map(t => t.id === next.id ? next : t) })} />
            ))}
          </div> : <p className="empty-tasks">Añade la primera tarea del equipo con «Nueva tarea».</p>}
        </section>
        <footer className={'sync ' + (offline ? 'offline' : live ? 'live' : 'local')} aria-live="polite">
          {offline ? <><WifiOff size={16} />Sin conexión al servidor</>
            : live ? <><Radio size={16} />Sincronización en vivo</> : <><HardDrive size={16} />Guardado en este navegador</>}
        </footer>
      </main>
      {panel && <BoardDialog {...props} identity={identity} panel={panel} close={() => setPanel(null)} />}
    </>
  )
}
