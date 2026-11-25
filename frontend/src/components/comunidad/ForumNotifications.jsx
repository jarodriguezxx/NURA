import { useEffect, useId, useRef, useState } from 'react'
import { IconBell, IconX } from '@tabler/icons-react'
import { forumNotificationSummary, listForumNotifications, readForumNotification } from '../../services/foro.js'
import { moderationSummary } from '../../services/moderacion.js'
import { ghost } from '../ui.js'

export default function ForumNotifications({ token, canModerate = false, onReview, onModerationCount, onModerationError }) {
  const id = useId()
  const container = useRef(null)
  const trigger = useRef(null)
  const busy = useRef(false)
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [pending, setPending] = useState(null)
  const [summaryError, setSummaryError] = useState('')
  const [items, setItems] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let fetching = false
    async function refresh() {
      if (fetching || document.hidden) return
      fetching = true
      try {
        const [own, moderation] = await Promise.all([forumNotificationSummary(token), canModerate ? moderationSummary(token) : null])
        if (!active) return
        setUnread(own.no_leidas)
        setSummaryError('')
        if (moderation) { setPending(moderation.pendientes); onModerationCount?.(moderation.pendientes); onModerationError?.('') }
      } catch (failure) {
        if (active) { setSummaryError(failure.message); onModerationError?.(failure.message) }
      } finally { fetching = false }
    }
    refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    window.addEventListener('nura:foro-changed', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('nura:foro-changed', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [token, canModerate, attempt, onModerationCount, onModerationError])

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    setError('')
    listForumNotifications(token).then(data => {
      if (active) { setItems(data.notificaciones); setCursor(data.siguiente) }
    }).catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, open, attempt])

  useEffect(() => {
    if (!open) return
    const outside = event => { if (!container.current?.contains(event.target)) setOpen(false) }
    const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  async function read(item) {
    if (busy.current) return
    busy.current = true
    setError('')
    try { await readForumNotification(token, item.id); setAttempt(value => value + 1) }
    catch (failure) { setError(failure.message) }
    finally { busy.current = false }
  }

  async function more() {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setError('')
    try {
      const data = await listForumNotifications(token, cursor)
      setItems(previous => [...previous, ...data.notificaciones.filter(item => !previous.some(old => old.id === item.id))])
      setCursor(data.siguiente)
    } catch (failure) { setError(failure.message) }
    finally { busy.current = false; setLoading(false) }
  }

  const total = unread + (pending || 0)
  return <div className="nura-community relative" ref={container}>
    <button ref={trigger} type="button" aria-label="Notificaciones" aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)} className="relative grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/70 dark:hover:bg-white/10">
      <IconBell size={20} stroke={1.5} aria-hidden />
      {total > 0 && <span aria-label={`${total} avisos pendientes`} className="absolute -right-1 -top-1 rounded-full bg-[#581E4B] px-1.5 text-[10px] text-white">{total > 99 ? '99+' : total}</span>}
    </button>
    {open && <section id={id} aria-label="Notificaciones del Foro" className="nura-card nura-popover absolute right-0 top-12 z-50 max-h-[70vh] w-[min(360px,calc(100vw-40px))] overflow-y-auto p-5 shadow-xl">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-ink">Notificaciones del Foro</h2>
        <button type="button" aria-label="Cerrar notificaciones" onClick={() => { setOpen(false); trigger.current?.focus() }}><IconX size={20} aria-hidden /></button>
      </div>
      {summaryError && <p role="alert" className="community-error mt-3 text-sm">{summaryError}</p>}
      {canModerate && <div className="mt-4 rounded-xl bg-lila-50 p-3 dark:bg-[#362d40]">
        <p className="text-sm text-ink">{pending === null ? 'Consultando revisión…' : `${pending} pendientes de revisión o reportes`}</p>
        <button type="button" className={ghost + ' mt-2'} onClick={() => { setOpen(false); onReview?.() }}>Revisar Foro</button>
      </div>}
      <p className="mt-4 text-xs text-muted">Los motivos siguientes son privados y solo se muestran a su autor.</p>
      {error && <p role="alert" className="community-error mt-3 text-sm">{error}</p>}
      {!loading && !error && items.length === 0 && <p className="mt-4 text-sm text-muted">No tienes avisos de moderación.</p>}
      <ul className="mt-3 space-y-3">{items.map(item => <li key={item.id} className="rounded-xl border border-line p-3">
        <p className="text-sm font-semibold text-ink">Tu {item.tipo === 'publicacion' ? 'publicación' : 'comentario'} #{item.contenido_id} no está disponible</p>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">Motivo: {item.motivo}</p>
        <time dateTime={item.creada_en} className="mt-2 block text-xs text-muted">{new Date(item.creada_en).toLocaleString('es-MX')}</time>
        {item.leida ? <span className="mt-2 block text-xs text-muted">Leída</span>
          : <button type="button" className={ghost + ' mt-2'} onClick={() => read(item)}>Marcar como leída</button>}
      </li>)}</ul>
      {loading && <p role="status" className="mt-3 text-sm">Cargando notificaciones…</p>}
      {cursor && <button type="button" disabled={loading} className={ghost + ' mt-3'} onClick={more}>Ver notificaciones anteriores</button>}
      <button type="button" disabled={loading} className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Actualizar notificaciones</button>
    </section>}
  </div>
}
