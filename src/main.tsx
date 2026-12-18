import '@fontsource-variable/dm-sans'
import './style.css'
import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Room } from './contract'
import { store } from './store'
import { validId } from './domain'
import { exampleRoom } from './example'
import { assetUrl } from './paths'
import Board from './ui/Board'
import Landing from './ui/Landing'

function link(id: string) {
  return '?sala=' + encodeURIComponent(id)
}

function App() {
  const [route, setRoute] = useState(location.search)
  const [room, setRoom] = useState<Room>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const timeout = useRef<number>(undefined)
  const notify = useCallback((message: string) => {
    window.clearTimeout(timeout.current)
    setNotice(message)
    timeout.current = window.setTimeout(() => setNotice(''), 3800)
  }, [])

  function open(id: string) {
    const search = id ? link(id) : ''
    if (search === route) return
    history.pushState(null, '', location.pathname + search)
    setRoute(search)
  }

  useEffect(() => {
    const navigate = () => setRoute(location.search)
    window.addEventListener('popstate', navigate)
    return () => window.removeEventListener('popstate', navigate)
  }, [])

  const hasSala = new URLSearchParams(route).has('sala')

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    setError('')
    setRoom(undefined)
    if (!hasSala) return () => { active = false }
    async function enter() {
      const params = new URLSearchParams(route)
      const id = params.get('sala') ?? ''
      if (!validId(id)) {
        throw new Error('El enlace del trabajo está incompleto o no es válido.')
      }
      const initial = await store.load(id)
      if (!active) return
      if (!initial) throw new Error('No encontramos este trabajo. Comprueba el enlace y el servidor de origen.')
      setRoom(initial)
      unsubscribe = store.subscribe(initial.id, next => {
        if (active) setRoom(prev => prev && prev.version > next.version ? prev : next)
      })
    }
    enter().catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'No pudimos abrir el trabajo.')
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [route, hasSala])

  useEffect(() => {
    document.title = (room ? room.title + ' · ' : '') + 'Semáforo de Equipo · SyncU'
  }, [room?.title])

  async function save(next: Room) {
    if (busy) return false
    setBusy(true)
    const initialUrl = location.search
    try {
      const saved = await store.save(next)
      if (location.search !== initialUrl) return false
      if (saved.id !== room?.id) open(saved.id)
      else setRoom(prev => prev && prev.version > saved.version ? prev : saved)
      return true
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'No pudimos guardar. Inténtalo otra vez.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function tryDemo() {
    await save(exampleRoom())
  }

  return <>
    {!hasSala ? (
      <Landing rooms={store.list()} busy={busy} tryDemo={tryDemo} createRoom={save} open={open} />
    ) : room ? (
      <Board key={room.id} room={room} rooms={store.list()} live={store.mode(room.id) === 'live'}
        offline={store.mode(room.id) === 'offline'} busy={busy} save={save} open={open}
        home={() => open('')} notify={notify} />
    ) : (
      <main className="welcome">
        <img src={assetUrl('logo.svg')} width="44" alt="SyncU" />
        {error ? <>
          <h1>No se pudo abrir el trabajo</h1>
          <p role="alert">{error}</p>
          <button className="btn" onClick={() => location.reload()}>Reintentar</button>
          <a className="btn primary" href="./" onClick={e => { e.preventDefault(); open('') }}>Ir al inicio</a>
        </> : <p role="status">Abriendo el tablero…</p>}
      </main>
    )}
    <div role="status" className="toast">{notice}</div>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
