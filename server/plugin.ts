import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { IncomingMessage } from 'node:http'
import type { Plugin, PreviewServer, ViteDevServer } from 'vite'
import { sendNotification } from 'web-push'
import { createAlerts } from './push'
import { validId, validRoom, validTaskTransition } from '../src/domain'
import type { Room } from '../src/contract'

function readRoom(file: string, id: string): Room | null {
  try {
    const room: unknown = JSON.parse(readFileSync(file, 'utf8'))
    if (!validRoom(room) || room.id !== id) throw new Error('Datos dañados')
    return room
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function body(req: IncomingMessage, limit = 512 * 1024): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw new RangeError()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function sameOrigin(req: IncomingMessage) {
  const { origin, host } = req.headers
  return !origin || origin === 'http://' + host || origin === 'https://' + host
}

function mount({ middlewares, httpServer }: ViteDevServer | PreviewServer) {
  const dir = resolve(process.env.ENLACE_DATA_DIR || '.enlaceclaro')
  const alerts = createAlerts(dir, id => readRoom(resolve(dir, id + '.json'), id), sendNotification)
  const enabled = process.env.ENLACE_DISABLE_PUSH !== '1'
  if (enabled && httpServer) {
    const timer = setInterval(() => void alerts.run(), 60_000)
    timer.unref()
    httpServer.once('close', () => clearInterval(timer))
  }
  middlewares.use('/api/alerts', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    function finish(status: number, data?: { publicKey: string }) {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    if (!sameOrigin(req)) return finish(403)
    try {
      if (req.method === 'GET' && req.url === '/key') return finish(200, { publicKey: alerts.key() })
      const id = req.url?.slice(1)
      if (!validId(id)) return finish(400)
      if (req.method !== 'PUT' && req.method !== 'DELETE') return finish(405)
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return finish(415)
      let input: unknown
      try {
        input = await body(req, 8192)
      } catch (error) {
        return finish(error instanceof RangeError ? 413 : 400)
      }
      if (req.method === 'DELETE') return finish(alerts.remove(id, input))
      const status = alerts.put(id, input)
      if (status === 204 && enabled) void alerts.run()
      finish(status)
    } catch {
      finish(500)
    }
  })
  middlewares.use('/api/rooms', async (req, res) => {
    res.setHeader('X-EnlaceClaro', '1')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    function send(code: number, room: Room | null = null) {
      res.statusCode = code
      res.end(JSON.stringify(room))
    }

    if (!sameOrigin(req)) return send(403)
    // Permite detectar la API antes de crear un trabajo sin listar salas.
    if (req.method === 'GET' && req.url === '/') return send(204)
    const id = req.url?.slice(1)
    if (!validId(id)) return send(400)
    const file = resolve(dir, id + '.json')
    try {
      if (req.method === 'GET') {
        const room = readRoom(file, id)
        return send(room ? 200 : 404, room)
      }
      if (req.method !== 'PUT') return send(405)
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415)
      let input: unknown
      try {
        input = await body(req)
      } catch (error) {
        return send(error instanceof RangeError ? 413 : 400)
      }
      if (!validRoom(input) || input.id !== id) return send(400)

      // Servidor local de un solo proceso. Ningún await entre comprobar y reemplazar.
      const current = readRoom(file, id)
      if ((current?.version ?? 0) !== input.version) return send(409)
      if (!validTaskTransition(current, input)) return send(400)
      const saved = { ...input, version: input.version + 1 }
      mkdirSync(dir, { recursive: true })
      const temp = file + '.' + process.pid + '.tmp'
      writeFileSync(temp, JSON.stringify(saved), { mode: 0o600 })
      renameSync(temp, file)
      send(current ? 200 : 201, saved)
    } catch {
      send(500)
    }
  })
}

export default function roomsPlugin(): Plugin {
  return {
    name: 'enlaceclaro-rooms',
    configureServer: mount,
    configurePreviewServer: mount,
  }
}
