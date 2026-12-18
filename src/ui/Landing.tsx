import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, BellRing, CheckCircle2, FolderKanban, HardDrive,
  ListChecks, MessageCircle, Play, Plus, Radio, Share2, Shuffle,
  Sparkles, Users, X,
} from 'lucide-react'
import type { Room } from '../contract'
import { assetUrl } from '../paths'
import { RoomForm } from './Forms'
import { dateLabel } from './fields'
import './dialogs.css'
import './landing.css'

interface LandingProps {
  rooms: Room[]
  busy: boolean
  tryDemo: () => Promise<void>
  createRoom: (room: Room) => Promise<boolean>
  open: (id: string) => void
}

const steps = [
  {
    number: '01',
    title: 'Crea el trabajo en segundos',
    text: 'Escribe la materia, la fecha de entrega, los nombres del equipo y pega una tarea por línea. La meta interna se calcula dos días antes.',
  },
  {
    number: '02',
    title: 'Reparte y mueve el semáforo',
    text: 'Asigna responsables a mano o usa el reparto justo al azar. Cada integrante cambia su estado entre Pendiente, En proceso y Listo.',
  },
  {
    number: '03',
    title: 'Comparte o copia el resumen',
    text: 'Abre el tablero desde cualquier dispositivo con servidor activo o copia el resumen formateado para enviarlo al chat del grupo.',
  },
]

const features = [
  {
    icon: CheckCircle2,
    title: 'Semáforo y progreso claro',
    text: 'Visualiza al instante qué tareas están pendientes, en proceso o listas con una barra de avance real.',
  },
  {
    icon: Shuffle,
    title: 'Reparto justo al azar',
    text: 'Sortea solo las tareas pendientes equilibrando la carga entre quienes tienen menos pendientes asignados.',
  },
  {
    icon: ListChecks,
    title: 'Comentarios y subtareas',
    text: 'Desglosa cada entrega en pasos concretos y guarda notas con autoría por integrante.',
  },
  {
    icon: MessageCircle,
    title: 'Resumen listo para el chat',
    text: 'Genera con un clic el texto ordenado por fecha de vencimiento para pegarlo en WhatsApp o Telegram.',
  },
  {
    icon: BellRing,
    title: 'Avisos del día anterior',
    text: 'Identifícate en el tablero para ver alertas antes de vencer, descargar el calendario .ics o activar notificaciones.',
  },
  {
    icon: Users,
    title: 'Sin cuentas ni instalaciones',
    text: 'Funciona directo en el navegador del computador o celular, sin registros previos ni contraseñas.',
  },
]

function CreateRoomModal({ busy, createRoom, close }: {
  busy: boolean
  createRoom: (room: Room) => Promise<boolean>
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  async function submit(next: Room) {
    if (busy) return
    setFailed(false)
    if (await createRoom(next)) close()
    else setFailed(true)
  }

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="landing-dialog-title"
      onCancel={e => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="modal-header">
        <h2 id="landing-dialog-title">Nuevo trabajo</h2>
        <button type="button" className="icon-btn" disabled={busy} onClick={close} aria-label="Cerrar">
          <X size={20} />
        </button>
      </div>
      <RoomForm submit={submit} close={close} blocked={busy} />
      {failed && (
        <p className="modal-alert" role="alert">
          No pudimos crear el trabajo. Comprueba los datos e inténtalo de nuevo.
        </p>
      )}
    </dialog>
  )
}

export default function Landing({ rooms, busy, tryDemo, createRoom, open }: LandingProps) {
  const [creating, setCreating] = useState(false)

  return (
    <div className="landing-page">
      <header className="site-header landing-header">
        <div className="container landing-nav">
          <a className="brand" href="./" aria-label="SyncU">
            <img alt="" src={assetUrl('logo.svg')} />
            <span>SyncU</span>
          </a>
          <nav className="landing-links" aria-label="Navegación principal">
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#funciones">Funciones</a>
            {rooms.length > 0 && <a href="#recientes">Mis trabajos</a>}
          </nav>
          <div className="landing-nav-actions">
            <button type="button" className="btn landing-nav-secondary" disabled={busy} onClick={() => setCreating(true)}>
              <Plus size={17} />
              <span>Crear trabajo</span>
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void tryDemo()}>
              <Play size={16} />
              <span>Probar ejemplo</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="container landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-badge">
              <Sparkles size={15} />
              Tablero web para equipos universitarios
            </span>
            <h1>Coordina entregas en grupo sin crear cuentas</h1>
            <p className="landing-lead">
              Organiza tareas, reparte pendientes al azar y sigue el avance con un semáforo simple
              desde el navegador del celular o computador.
            </p>
            <div className="landing-ctas">
              <button type="button" className="btn primary landing-cta-main" disabled={busy} onClick={() => void tryDemo()}>
                <Play size={17} />
                <span>Probar ejemplo interactivo</span>
              </button>
              <button type="button" className="btn landing-cta-alt" disabled={busy} onClick={() => setCreating(true)}>
                <Plus size={18} />
                <span>Crear nuevo trabajo</span>
              </button>
            </div>
            <ul className="landing-highlights">
              <li><span className="dot done-dot" aria-hidden="true" />Listo para probar al instante</li>
              <li><span className="dot doing-dot" aria-hidden="true" />Meta interna automática (−2 días)</li>
              <li><span className="dot pending-dot" aria-hidden="true" />Resumen copiable en 1 clic</li>
            </ul>
          </div>

          <div className="landing-preview" aria-hidden="true">
            <div className="preview-top">
              <div>
                <span className="preview-subject">Marketing digital</span>
                <strong>Estrategia de redes sociales</strong>
              </div>
              <img src={assetUrl('hero.svg')} alt="" className="preview-hero-art" />
            </div>
            <div className="preview-progress">
              <div className="preview-progress-row">
                <span>Progreso del equipo</span>
                <strong>50%</strong>
              </div>
              <div className="preview-track"><span style={{ width: '50%' }} /></div>
            </div>
            <div className="preview-rows">
              <div className="preview-row">
                <span>Investigar público objetivo</span>
                <em className="status done"><span className="dot" />Listo</em>
              </div>
              <div className="preview-row">
                <span>Analizar la competencia</span>
                <em className="status doing"><span className="dot" />En proceso</em>
              </div>
              <div className="preview-row">
                <span>Redactar la propuesta</span>
                <em className="status pending"><span className="dot" />Pendiente</em>
              </div>
            </div>
          </div>
        </section>

        {rooms.length > 0 && (
          <section id="recientes" className="container landing-section">
            <div className="section-heading">
              <span className="section-kicker"><FolderKanban size={16} />En este navegador</span>
              <h2>Tus trabajos recientes</h2>
              <p>Retoma un tablero abierto anteriormente con un solo clic.</p>
            </div>
            <div className="recent-grid">
              {rooms.map(item => {
                const done = item.tasks.filter(t => t.status === 'done').length
                return (
                  <button type="button" key={item.id} className="recent-card" onClick={() => open(item.id)}>
                    <div className="recent-meta">
                      <span className="recent-subject">{item.subject}</span>
                      <strong>{item.title}</strong>
                      <small>Entrega {dateLabel(item.due, true)} · {done}/{item.tasks.length} listas</small>
                    </div>
                    <ArrowRight size={18} className="recent-arrow" />
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <section id="como-funciona" className="container landing-section">
          <div className="section-heading">
            <span className="section-kicker">Flujo en 3 pasos</span>
            <h2>Del listado de ideas a la entrega final</h2>
            <p>Diseñado para pasar de cero a un tablero ordenado en menos de un minuto.</p>
          </div>
          <div className="steps-grid">
            {steps.map(step => (
              <article key={step.number} className="step-card">
                <span className="step-num">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="funciones" className="container landing-section">
          <div className="section-heading">
            <span className="section-kicker">Todo lo necesario</span>
            <h2>Pensado para trabajos académicos reales</h2>
            <p>Sin paneles complejos ni curvas de aprendizaje para el resto del grupo.</p>
          </div>
          <div className="features-grid">
            {features.map(feature => {
              const Icon = feature.icon
              return (
                <article key={feature.title} className="feature-card">
                  <span className="feature-icon"><Icon size={20} /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="container landing-section">
          <div className="modes-card">
            <div className="modes-copy">
              <h2>Cómo funciona el guardado</h2>
              <p>
                En esta versión publicada en la web, todas las funciones del tablero se ejecutan
                directamente en tu navegador. Si ejecutas el proyecto en local o en Codespaces, se
                habilita la sincronización en vivo por enlace.
              </p>
            </div>
            <div className="modes-list">
              <div className="mode-pill">
                <HardDrive size={18} />
                <div>
                  <strong>Demo estática (GitHub Pages)</strong>
                  <span>Persistencia local instantánea en tu dispositivo</span>
                </div>
              </div>
              <div className="mode-pill">
                <Radio size={18} />
                <div>
                  <strong>Servidor local / Codespaces</strong>
                  <span>Edición colaborativa en vivo con ?sala=…</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="container landing-cta-band">
          <div>
            <h2>¿Listo para probar el tablero?</h2>
            <p>Abre el ejemplo editable o arma tu propio trabajo en segundos.</p>
          </div>
          <div className="landing-ctas">
            <button type="button" className="btn primary" disabled={busy} onClick={() => void tryDemo()}>
              <Play size={17} />
              <span>Probar ejemplo interactivo</span>
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => setCreating(true)}>
              <Share2 size={17} />
              <span>Crear nuevo trabajo</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="container landing-footer">
        <span>SyncU · Semáforo de Equipo</span>
        <span>Hecho para coordinar entregas sin fricción</span>
      </footer>

      {creating && <CreateRoomModal busy={busy} createRoom={createRoom} close={() => setCreating(false)} />}
    </div>
  )
}
