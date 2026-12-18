import type { Room } from '../src/contract'
import { uid } from '../src/domain'

export function exampleRoom(): Room {
  return {
    id: uid(), version: 0, title: 'Trabajo de campo', subject: 'Biología',
    due: '2032-03-02', target: '2032-02-29',
    members: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }, { id: 'c', name: 'Caro' }],
    tasks: [
      { id: '1', title: 'Exponer', memberId: null, due: '2032-03-01', status: 'pending' },
      { id: '2', title: 'Observar', memberId: 'a', due: '2032-02-27', status: 'done' },
      { id: '3', title: 'Analizar', memberId: 'a', due: '2032-02-28', status: 'doing' },
    ],
  }
}
