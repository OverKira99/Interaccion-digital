import type { Member, Status } from '../contract'

export const statuses: Record<Status, string> = {
  pending: 'Pendiente',
  doing: 'En proceso',
  done: 'Listo',
}

export function dateLabel(iso: string, full = false) {
  const date = new Date(iso + 'T12:00:00')
  const year = full || date.getFullYear() !== new Date().getFullYear()
  const month = date.toLocaleString('es-CO', { month: 'short' }).replace('.', '')
  return date.getDate() + ' ' + month + (year ? ' ' + date.getFullYear() : '')
}

export function Avatar({ member, index }: { member: Member; index: number }) {
  const initials = member.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('')
  return <span className={'avatar color-' + index % 6} aria-hidden="true">{initials.toUpperCase()}</span>
}

export function OwnerOptions({ members }: { members: Member[] }) {
  return <>
    <option value="">Sin asignar</option>
    {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
  </>
}

export function StateOptions() {
  return Object.entries(statuses).map(([value, name]) => <option key={value} value={value}>{name}</option>)
}
