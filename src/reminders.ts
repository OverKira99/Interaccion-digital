import type { Room, Task } from './contract'

function openTasks(room: Room, memberId: string): Task[] {
  if (!room.members.some(member => member.id === memberId)) return []
  return room.tasks.filter(task => task.memberId === memberId && task.status !== 'done')
}

export function remindersDue(room: Room, memberId: string, now = new Date()): Task[] {
  // Un día de calendario local puede durar 23 o 25 horas.
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const due = [tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate()]
    .map((value, i) => String(value).padStart(i === 0 ? 4 : 2, '0')).join('-')
  return openTasks(room, memberId).filter(task => task.due === due)
}

function escapeText(value: string): string {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}

const utf8 = new TextEncoder()

// RFC 5545 §3.1. El espacio de continuación cuenta dentro de los 75 bytes.
function fold(line: string): string {
  if (utf8.encode(line).length <= 75) return line
  let result = ''
  let size = 0
  for (const character of line) {
    const bytes = utf8.encode(character).length
    if (size + bytes > 75) {
      result += '\r\n '
      size = 1
    }
    result += character
    size += bytes
  }
  return result
}

export function calendarReminder(room: Room, memberId: string): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SyncU//Semaforo de Equipo//ES']
  for (const task of openTasks(room, memberId)) {
    // El identificador aleatorio de tarea es estable y evita revelar la clave de la sala.
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + task.id + '@syncu.local',
      'DTSTAMP:' + stamp,
      'SEQUENCE:' + room.version,
      'DTSTART;VALUE=DATE:' + task.due.replaceAll('-', ''),
      'TRANSP:TRANSPARENT',
      'SUMMARY:' + escapeText(task.title),
      'DESCRIPTION:' + escapeText(room.title + ' · ' + room.subject),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P1D',
      'DESCRIPTION:' + escapeText('Vence mañana: ' + task.title),
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
