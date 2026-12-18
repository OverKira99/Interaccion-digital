import type { Room, Task } from './contract'
import { targetDate, uid } from './domain'

function inDays(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-')
}

export function exampleRoom(): Room {
  const due = inDays(12)
  const members = ['Valentina', 'Mateo', 'Sofía', 'Daniel'].map(name => ({ id: uid(), name }))
  const tasks: Omit<Task, 'id'>[] = [
    { title: 'Investigar el público objetivo', memberId: members[0].id, due: inDays(1), status: 'done' },
    { title: 'Analizar la competencia', memberId: members[1].id, due: inDays(2), status: 'doing' },
    { title: 'Redactar la propuesta', memberId: members[2].id, due: inDays(4), status: 'pending' },
    { title: 'Definir los indicadores', memberId: members[3].id, due: inDays(5), status: 'done' },
    { title: 'Diseñar la presentación', memberId: members[2].id, due: inDays(8), status: 'doing' },
    { title: 'Revisar la entrega final', memberId: members[1].id, due: inDays(10), status: 'pending' },
  ]
  return {
    id: uid(), version: 0,
    title: 'Estrategia de redes sociales',
    subject: 'Marketing digital',
    due, target: targetDate(due), members,
    tasks: tasks.map(task => ({ ...task, id: uid() })),
  }
}
