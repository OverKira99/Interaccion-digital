import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { Room, Subtask, Task } from '../contract'
import { uid } from '../domain'

interface TaskDetailsProps {
  task: Task
  room: Room
  panel: 'comments' | 'subtasks'
  identityId: string
  blocked: boolean
  close: () => void
  submit: (room: Room) => void
}

const timestamp = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' })

export function TaskDetails({
  task, room, panel, identityId, blocked, close, submit,
}: TaskDetailsProps) {
  const [initialId] = useState(identityId)
  const [comment, setComment] = useState('')
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks ?? [])
  const [pendingTitle, setPendingTitle] = useState('')
  const owner = room.members.find(member => member.id === task.memberId)
  const canComment = !!owner && owner.id === identityId && identityId === initialId
  const comments = task.comments ?? []
  const changed = panel === 'comments' ? canComment && !!comment.trim() :
    !!pendingTitle.trim() || subtasks.some((item, i) => item !== task.subtasks?.[i])
  function save() {
    if (blocked || !changed) return
    const next = { ...task }
    if (panel === 'comments') {
      if (!canComment || !owner || comments.length >= 50) return
      next.comments = [...comments, {
        id: uid(), authorId: owner.id, authorName: owner.name,
        createdAt: new Date().toISOString(), text: comment.trim(),
      }]
    } else {
      next.subtasks = pendingTitle.trim()
        ? [...subtasks, { id: uid(), title: pendingTitle.trim(), done: false }]
        : subtasks
    }
    submit({ ...room, tasks: room.tasks.map(item => item.id === task.id ? next : item) })
  }

  function addSubtask() {
    if (!pendingTitle.trim() || subtasks.length >= 50) return
    setSubtasks([...subtasks, { id: uid(), title: pendingTitle.trim(), done: false }])
    setPendingTitle('')
  }

  return <form className="modal-body task-details" onSubmit={event => { event.preventDefault(); save() }}>
    <strong>{task.title}</strong>
    {panel === 'comments' && <section aria-label="Comentarios de la tarea">
      {comments.length ? <ol className="comments">
        {[...comments].reverse().map(item => <li key={item.id}>
          <strong>{item.authorName}</strong>
          <time dateTime={item.createdAt}>{timestamp.format(new Date(item.createdAt))}</time>
          <p>{item.text}</p>
        </li>)}
      </ol> : <p>Todavía no hay comentarios.</p>}
      {comments.length >= 50 ? <p>Se alcanzó el límite de 50 comentarios.</p>
        : canComment || comment ? <label>Nuevo comentario
          <textarea readOnly={!canComment} value={comment} maxLength={500} rows={2}
            placeholder="Comparte un avance o una dificultad" onChange={e => setComment(e.target.value)} />
        </label>
          : <p>Solo puede comentar el responsable guardado. Si te corresponde, elige tu nombre en <strong>Mis avisos → Quién soy</strong>.</p>}
    </section>}
    {panel === 'subtasks' && <section aria-label="Subtareas de la tarea">
      {!!subtasks.length && <ul className="subtasks">
        {subtasks.map((item, index) => <li key={item.id}>
          <label className="modal-check">
            <input type="checkbox" checked={item.done} onChange={() =>
              setSubtasks(subtasks.map(s => s === item ? { ...item, done: !item.done } : s))} />
            <span>{item.title}</span>
          </label>
          {index >= (task.subtasks?.length ?? 0) && <button type="button" className="icon-btn"
            aria-label={'Quitar subtarea ' + item.title} onClick={() => setSubtasks(subtasks.filter(s => s !== item))}>
            <X size={16} />
          </button>}
        </li>)}
      </ul>}
      {subtasks.length >= 50 ? <p>Se alcanzó el límite de 50 subtareas.</p> : <div className="subtask-entry">
        <label>Nueva subtarea
          <input value={pendingTitle} maxLength={120} placeholder="Ej. Leer la guía"
            onChange={e => setPendingTitle(e.target.value)} onKeyDown={event => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                addSubtask()
              }
            }} />
        </label>
        <button type="button" className="btn" aria-label="Añadir subtarea" disabled={!pendingTitle.trim()} onClick={addSubtask}>
          <Plus size={18} />Añadir
        </button>
      </div>}
    </section>}
    {comment && !canComment && <p role="alert">Cambió la identidad seleccionada. Vuelve a abrir los comentarios con tu nombre.</p>}
    <div className="modal-actions">
      <button className="btn" type="button" onClick={close}>Volver</button>
      {(panel === 'subtasks' || canComment) &&
        <button className="btn primary" disabled={blocked || !changed}>Guardar cambios</button>}
    </div>
  </form>
}
