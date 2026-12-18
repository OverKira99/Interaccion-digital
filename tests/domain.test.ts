import assert from 'node:assert/strict'
import test from 'node:test'
import { distribute, progress, summary, targetDate, validRoom } from '../src/domain'
import { exampleRoom } from './fixture'

test('la meta resta dos días de calendario incluso al cambiar de año y en bisiestos', () => {
  assert.equal(targetDate('2032-03-02'), '2032-02-29')
  assert.equal(targetDate('2033-01-01'), '2032-12-30')
  assert.throws(() => targetDate('2033-02-29'))
})

test('valida fechas, enlaces, integrantes, estados y referencias antes de persistir', () => {
  const room = exampleRoom()
  const [task] = room.tasks
  assert.ok(validRoom(room))
  assert.ok(validRoom({ ...room, target: null, tasks: [] }))
  for (const change of [
    { id: '../otra' }, { title: '  ' }, { version: -1 }, { target: room.due },
    { members: [] }, { members: [...room.members, room.members[0]] },
    { tasks: [task, task] }, { tasks: [{ ...task, status: 'unknown' }] },
    { tasks: [{ ...task, memberId: 'ausente' }] }, { tasks: [{ ...task, due: '2032-03-03' }] },
  ]) assert.equal(validRoom({ ...room, ...change }), false, JSON.stringify(change))
})

test('la ruleta equilibra, incluso con menos tareas que personas o sobrantes', () => {
  const room = exampleRoom()
  const task = room.tasks[0]!
  for (const size of [0, 1, 2, 3, 4, 17, 500]) {
    const tasks = Array.from({ length: size }, (_, i) => ({ ...task, id: String(i), memberId: 'a' }))
    const result = distribute({ ...room, tasks }, () => 0.99)
    const counts = room.members.map(m => result.tasks.filter(t => t.memberId === m.id).length)
    assert.equal(counts.reduce((a, b) => a + b), size)
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1)
    assert.ok(tasks.every(t => t.memberId === 'a'), 'la vista previa conserva el original')
  }
  assert.throws(() => distribute({ ...room, members: [] }))
})

test('la ruleta sortea entre quienes tienen menor carga y respeta trabajo iniciado o listo', () => {
  const room = exampleRoom()
  const first = distribute(room, () => 0)
  const last = distribute(room, () => 0.99)
  assert.equal(first.tasks[0]?.memberId, 'b')
  assert.equal(last.tasks[0]?.memberId, 'c')
  assert.deepEqual(first.tasks.slice(1), room.tasks.slice(1))
})

test('solo las tareas listas aportan al progreso', () => {
  const room = exampleRoom()
  assert.equal(progress({ ...room, tasks: [] }), 0)
  assert.equal(progress(room), 33)
  assert.equal(progress({ ...room, tasks: room.tasks.map(t => ({ ...t, status: 'done' })) }), 100)
  const tasks = Array.from({ length: 200 }, (_, i) => ({ ...room.tasks[i ? 1 : 0], id: String(i) }))
  assert.equal(progress({ ...room, tasks }), 99, 'el redondeo no debe anunciar un cierre prematuro')
})

test('el resumen detalla fechas, responsables y semáforo por vencimiento', () => {
  const room = exampleRoom()
  const message = summary(room)
  for (const value of [room.title, room.subject, '02/03/2032', '29/02/2032', '1 de 3',
    'Pendiente', 'En proceso', 'Listo', 'Ana', 'Sin asignar', '01/03/2032']) {
    assert.ok(message.includes(value), value)
  }
  assert.match(message, /Observar.*Analizar.*Exponer/s)
  assert.doesNotMatch(summary({ ...room, target: null }), /Meta interna/)
})
