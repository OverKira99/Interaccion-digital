import type { Room, Status, Task, TaskComment } from './contract'

export function uid(): string {
  // randomUUID no está disponible en todos los navegadores sobre HTTP de la LAN.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
}

export function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)
}

function date(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const day = new Date(value)
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}

export function targetDate(due: string): string {
  if (!date(due)) throw new Error('Fecha de entrega inválida.')
  const day = new Date(due)
  day.setUTCDate(day.getUTCDate() - 2)
  return day.toISOString().slice(0, 10)
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= max && !/[\r\n]/.test(value)
}

function itemId(id: unknown): id is string {
  return typeof id === 'string' && /^[\w-]{1,64}$/.test(id)
}

function uniqueId(id: unknown, ids: Set<string>): boolean {
  if (!itemId(id) || ids.has(id)) return false
  ids.add(id)
  return true
}

function validTimestamp(value: unknown): boolean {
  return typeof value === 'string' && date(value.slice(0, 10)) &&
    /^T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/.test(value.slice(10))
}

function validDetails({ subtasks = [], comments = [] }: Task): boolean {
  if (!Array.isArray(subtasks) || subtasks.length > 50 ||
      !Array.isArray(comments) || comments.length > 50) return false
  const steps = new Set<string>()
  for (const step of subtasks) {
    if (!step || !uniqueId(step.id, steps) || !text(step.title, 120) || typeof step.done !== 'boolean') return false
  }
  const ids = new Set<string>()
  for (const comment of comments) {
    // El autor histórico puede haber salido del trabajo o cambiado de nombre.
    if (!comment || !uniqueId(comment.id, ids) || !itemId(comment.authorId) ||
        !text(comment.authorName, 50) || !validTimestamp(comment.createdAt) ||
        typeof comment.text !== 'string' || !comment.text.trim() || comment.text.length > 500) return false
  }
  return true
}

export function validRoom(value: unknown): value is Room {
  if (!value || typeof value !== 'object') return false
  const room = value as Room
  if (!validId(room.id) || !text(room.title, 120) || !text(room.subject, 100) ||
      !Number.isSafeInteger(room.version) || room.version < 0 || !date(room.due) ||
      !(room.target === null || (date(room.target) && room.target < room.due)) ||
      !Array.isArray(room.members) || !room.members.length || room.members.length > 100 ||
      !Array.isArray(room.tasks) || room.tasks.length > 500) return false

  const members = new Set<string>()
  const tasks = new Set<string>()
  return room.members.every(member => member && uniqueId(member.id, members) && text(member.name, 50)) &&
    room.tasks.every(task => task && uniqueId(task.id, tasks) && text(task.title, 120) &&
      date(task.due) && task.due <= room.due &&
      (task.memberId === null || members.has(task.memberId)) &&
      ['pending', 'doing', 'done'].includes(task.status) && validDetails(task))
}

function sameComment(a: TaskComment, b: TaskComment): boolean {
  return a.id === b.id && a.authorId === b.authorId && a.authorName === b.authorName &&
    a.text === b.text && a.createdAt === b.createdAt
}

// Se aplica después de validar estructura y versión. Las tareas eliminadas no se comparan.
export function validTaskTransition(previous: Room | null, next: Room): boolean {
  const before = new Map(previous?.tasks.map(task => [task.id, task]))
  return next.tasks.every(task => {
    const old = before.get(task.id)
    // Un cliente antiguo podría omitir la lista sin intención de vaciarla.
    if (old?.subtasks?.length && task.subtasks === undefined) return false
    const history = old?.comments ?? []
    const comments = task.comments ?? []
    if (history.length > comments.length ||
        !history.every((comment, index) => sameComment(comment, comments[index]))) return false
    if (history.length === comments.length) return true

    if (!task.memberId || old?.memberId !== task.memberId) return false
    const author = previous?.members.find(member => member.id === task.memberId)
    if (!author || !next.members.some(member => member.id === author.id && member.name === author.name)) return false
    return comments.slice(history.length).every(comment =>
      comment.authorId === author.id && comment.authorName === author.name)
  })
}

export function distribute(room: Room, random = Math.random): Room {
  if (!room.members.length) throw new Error('Agrega integrantes antes de repartir.')
  const loads = new Map(room.members.map(member => [member.id, 0]))
  for (const task of room.tasks) {
    if (task.status !== 'pending' && task.memberId) {
      loads.set(task.memberId, (loads.get(task.memberId) ?? 0) + 1)
    }
  }

  // Cada turno se sortea solo entre quienes tienen menos trabajo acumulado.
  const tasks = room.tasks.map(task => {
    if (task.status !== 'pending') return task
    const minimum = Math.min(...loads.values())
    const pool = room.members.filter(member => loads.get(member.id) === minimum)
    const winner = pool[Math.floor(random() * pool.length)]!
    loads.set(winner.id, minimum + 1)
    return { ...task, memberId: winner.id }
  })
  return { ...room, tasks }
}

function completed(room: Room) {
  return room.tasks.filter(task => task.status === 'done').length
}

export function progress(room: Room): number {
  const count = completed(room)
  if (!count) return 0
  if (count === room.tasks.length) return 100
  return Math.max(1, Math.min(99, Math.round(count * 100 / room.tasks.length)))
}

const labels: Record<Status, string> = {
  pending: '🔴 Pendiente', doing: '🟡 En proceso', done: '🟢 Listo',
}

function displayDate(iso: string) {
  return iso.split('-').reverse().join('/')
}

export function summary(room: Room): string {
  const lines = [
    `${room.title} · ${room.subject}`,
    `Entrega: ${displayDate(room.due)}`,
  ]
  if (room.target) lines.push(`Meta interna: ${displayDate(room.target)}`)
  lines.push(`Progreso: ${completed(room)} de ${room.tasks.length} tareas listas (${progress(room)} %)`)
  const names = new Map(room.members.map(member => [member.id, member.name]))
  const byDue = [...room.tasks].sort((a, b) => a.due.localeCompare(b.due))
  for (const task of byDue) {
    const owner = names.get(task.memberId ?? '') ?? 'Sin asignar'
    lines.push(`${labels[task.status]} · ${task.title} · ${owner} · ${displayDate(task.due)}`)
  }
  return lines.join('\n')
}
