import assert from 'node:assert/strict'
import test from 'node:test'
import { validRoom, validTaskTransition } from '../src/domain'
import { exampleRoom } from './fixture'

const comment = {
  id: 'c1', authorId: 'a', authorName: 'Ana', text: 'Lista la tabla.\nFalta el mapa.',
  createdAt: '2032-02-26T12:34:56.000Z',
}
const subtask = { id: 's1', title: 'Hacer mapa', done: false }

test('salas anteriores y detalles opcionales respetan los límites por tarea', () => {
  const room = exampleRoom()
  assert.ok(validRoom(room))
  const task = room.tasks[2]
  task.comments = Array.from({ length: 50 }, (_, i) => ({ ...comment, id: 'c' + i }))
  task.subtasks = Array.from({ length: 50 }, (_, i) => ({ ...subtask, id: 's' + i }))
  task.comments[0].text = 'a'.repeat(500)
  task.subtasks[0].title = 'b'.repeat(120)
  assert.ok(validRoom(room))
  task.comments.push({ ...comment, id: 'otro' })
  assert.equal(validRoom(room), false)
  task.comments.pop()
  task.subtasks.push({ ...subtask, id: 'otra' })
  assert.equal(validRoom(room), false)
})

test('se rechazan comentarios y subtareas malformados', () => {
  const room = exampleRoom()
  for (const details of [
    { comments: null }, { comments: [comment, comment] },
    { comments: [{ ...comment, authorName: '  ' }] },
    { comments: [{ ...comment, text: ' \n ' }] },
    { comments: [{ ...comment, text: 'a'.repeat(501) }] },
    { comments: [{ ...comment, createdAt: 'ayer' }] },
    { subtasks: {} }, { subtasks: [subtask, subtask] },
    { subtasks: [{ ...subtask, done: 'false' }] },
    { subtasks: [{ ...subtask, title: 'Una\notra' }] },
    { subtasks: [{ ...subtask, title: 'a'.repeat(121) }] },
  ]) {
    assert.equal(validRoom({ ...room, tasks: [{ ...room.tasks[2], ...details }] }), false, JSON.stringify(details))
  }
})

test('la reasignación conserva autores históricos y cambia quién puede comentar', () => {
  const original = exampleRoom()
  original.tasks[2].comments = [comment]
  assert.equal(validTaskTransition(null, original), false)
  const reassigned = structuredClone(original)
  reassigned.members.shift()
  reassigned.tasks.forEach(task => { task.memberId = 'b' })
  assert.ok(validRoom(reassigned))
  assert.ok(validTaskTransition(original, reassigned))
  const next = structuredClone(reassigned)
  const second = { ...comment, id: 'c2', text: 'Actualizado' }
  next.tasks[2].comments = [comment, second]
  assert.equal(validTaskTransition(reassigned, next), false)
  next.tasks[2].comments = [comment, { ...second, authorId: 'b', authorName: 'Beto' }]
  assert.ok(validTaskTransition(reassigned, next))
})
