export type Status = 'pending' | 'doing' | 'done'
export interface Member { id: string; name: string }
export interface TaskComment {
  id: string
  authorId: string
  authorName: string
  text: string
  createdAt: string
}
export interface Subtask {
  id: string
  title: string
  done: boolean
}
export interface Task {
  id: string
  title: string
  memberId: string | null
  due: string
  status: Status
  comments?: TaskComment[]
  subtasks?: Subtask[]
}
export interface Room {
  id: string
  title: string
  subject: string
  due: string
  target: string | null
  members: Member[]
  tasks: Task[]
  version: number
}
export interface RoomStore {
  load(id: string): Promise<Room | null>
  save(room: Room): Promise<Room>
  subscribe(id: string, receive: (room: Room) => void): () => void
  list(): Room[]
  mode(id: string): 'local' | 'live' | 'offline'
}
