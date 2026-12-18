import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarReminder, remindersDue } from '../src/reminders'
import { exampleRoom } from './fixture'

test('el aviso de mañana filtra por persona, fecha local y estado abierto', () => {
  const room = exampleRoom()
  const now = new Date(2032, 1, 27, 23, 59)
  const due = '2032-02-28'
  room.tasks[1].due = due // ya lista
  room.tasks.push(
    { id: '4', title: 'Visitar', due, memberId: 'a', status: 'pending' },
    { id: '5', title: 'Medir', due, memberId: 'b', status: 'pending' },
    { id: '6', title: 'Resumir', due, memberId: null, status: 'pending' },
    { id: '7', title: 'Leer', due: '2032-02-27', memberId: 'a', status: 'pending' },
    { id: '8', title: 'Editar', due: '2032-03-01', memberId: 'a', status: 'pending' },
  )
  assert.deepEqual(remindersDue(room, 'a', now).map(task => task.id).sort(), ['3', '4'])
  assert.deepEqual(remindersDue(room, 'b', now).map(task => task.id), ['5'])
  assert.deepEqual(remindersDue(room, '', now), [])
  assert.deepEqual(remindersDue(room, 'a', new Date(2032, 1, 28)), [])
  assert.deepEqual(remindersDue(room, 'a', new Date(2032, 1, 29)), [room.tasks[7]])
  room.members.shift()
  assert.deepEqual(remindersDue(room, 'a', now), [])
})

test('el calendario incluye un evento y una alarma de un día por tarea abierta propia', () => {
  const room = exampleRoom()
  room.tasks[0].memberId = 'a'
  room.tasks.push({ ...room.tasks[0], id: '4', title: 'Otra persona', memberId: 'b' })
  const calendar = calendarReminder(room, 'a')
  assert.ok(calendar.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'))
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'))
  assert.ok(!calendar.includes(room.id), 'el calendario no debe revelar la clave de edición')
  assert.doesNotMatch(calendar, /Otra persona|Observar/)
  const events = calendar.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) ?? []
  assert.equal(events.length, 2)
  assert.equal(new Set(calendar.match(/^UID:.+/gm)).size, 2)
  for (const event of events) {
    assert.match(event, /BEGIN:VALARM\r\n[\s\S]*TRIGGER:-P1D\r\n[\s\S]*END:VALARM/)
    assert.match(event, /ACTION:DISPLAY\r\n/)
  }
  assert.match(calendar, /DTSTART;VALUE=DATE:20320301\r\n/)
  assert.match(calendar, /DTSTART;VALUE=DATE:20320228\r\n/)
  assert.doesNotMatch(calendarReminder(room, 'c'), /BEGIN:VEVENT/)
})

test('el calendario escapa texto y pliega líneas por bytes sin romper acentos ni emojis', () => {
  const room = exampleRoom()
  const suffix = 'á🧪'.repeat(30)
  room.tasks[2].title = 'Análisis, agua; A\\B ' + suffix
  const calendar = calendarReminder(room, 'a')
  for (const line of calendar.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  const unfolded = calendar.replaceAll('\r\n ', '')
  assert.ok(unfolded.includes('SUMMARY:Análisis\\, agua\\; A\\\\B ' + suffix + '\r\n'))
})
