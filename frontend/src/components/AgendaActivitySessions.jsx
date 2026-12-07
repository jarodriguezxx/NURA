import { useEffect, useState } from 'react'
import { activityCalendar } from '../services/actividades.js'

export function useAgendaRefresh(refresh) {
  useEffect(() => {
    function update() {
      if (document.visibilityState === 'visible') refresh(true)
    }
    const interval = window.setInterval(update, 30000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', update)
    }
  }, [refresh])
}

export function useActivitySessions(token, start, end) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    let active = true
    let requesting = false
    async function load() {
      if (requesting) return
      requesting = true
      try {
        const { sesiones, fichas } = await activityCalendar(token, start, end)
        if (active) setResult({ start, end, sessions: sesiones, fichas: fichas || [] })
      } catch {
        if (active) setResult({ start, end, error: 'No pudimos consultar las sesiones de actividades.' })
      } finally {
        requesting = false
      }
    }
    function update() {
      if (document.visibilityState === 'visible') load()
    }
    load()
    const interval = window.setInterval(update, 30000)
    window.addEventListener('focus', update)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', update)
    }
  }, [token, start, end])

  const current = result?.start === start && result?.end === end ? result : null
  const byDate = new Map()
  for (const session of current?.sessions || []) {
    const day = byDate.get(session.fecha) || []
    day.push(session)
    byDate.set(session.fecha, day)
  }
  const fichasByDate = new Map()
  for (const ficha of current?.fichas || []) {
    const day = fichasByDate.get(ficha.fecha) || []
    day.push(ficha)
    fichasByDate.set(ficha.fecha, day)
  }
  return { byDate, fichasByDate, error: current?.error, loading: !current }
}

export function safeLink(value) {
  if (!value) return null
  try {
    const link = new URL(value)
    return link.protocol === 'https:' && !link.username && !link.password ? link.href : null
  } catch {
    return null
  }
}

export default function AgendaActivitySessions({ sessions, error, nextSession, onSelectDate }) {
  if (!error && !sessions.length && !nextSession) return null
  return <section className="agenda-activity-sessions space-y-2 border-t border-[#ECE4E7] pt-3" aria-label="Sesiones de actividades">
    <h3 className="ui-heading text-lg font-semibold">Sesiones de actividades</h3>
    {error && <p role="status" className="text-sm text-muted">{error}</p>}
    {!error && !sessions.length && nextSession && <button type="button"
      className="ui-link text-left text-sm font-semibold underline" onClick={() => onSelectDate(nextSession.fecha)}>
      Próxima sesión · {nextSession.nombre} · {new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(nextSession.fecha + 'T12:00:00'))}
    </button>}
    {sessions.length > 0 && <ul className="grid gap-2">
      {sessions.map(session => {
        const link = safeLink(session.enlace)
        return <li key={`${session.id_actividad}-${session.fecha}-${session.hora}`} className="rounded-xl border border-[#DBE3F2] bg-[#F4F7FC] p-3 text-sm">
          <p className="font-semibold text-[#40373C]">{session.nombre}</p>
          <p className="mt-1 text-[#4D5B73]">{session.tipo_programa} · {session.modalidad}{session.hora && ` · ${session.hora.slice(0, 5)} (UTC Pacífico (Mazatlán))`}</p>
          {session.sede && <p className="mt-1 break-words">{session.sede}</p>}
          {link && <a className="ui-link mt-2 inline-block font-semibold underline" href={link} target="_blank" rel="noreferrer">Abrir sesión</a>}
        </li>
      })}
    </ul>}
  </section>
}
