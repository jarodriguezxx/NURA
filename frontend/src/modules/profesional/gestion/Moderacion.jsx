import { useEffect, useRef, useState } from 'react'
import { listReports, listModerated } from '../../../services/moderacion.js'
import { DecisionForm } from '../../../components/comunidad/ModerationActions.jsx'
import { banner, card, eyebrow, ghost, pill } from '../../../components/ui.js'

export default function Moderacion({ token }) {
  const [tab, setTab] = useState('Por aprobar')
  const [items, setItems] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const paging = useRef(false)
  const state = { 'Por aprobar': 'Pendiente', Rechazados: 'Rechazado', Ocultos: 'Oculto', Retirados: 'Retirado' }[tab]

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setItems([])
    setCursor(null)
    const request = tab === 'Reportes' ? listReports(token) : listModerated(token, state)
    request.then(data => { if (active) { setItems(data.reportes || data.contenidos); setCursor(data.siguiente) } })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, tab, state, attempt])

  async function loadMore() {
    if (paging.current) return
    paging.current = true
    setMore(true)
    setError('')
    try {
      const data = tab === 'Reportes' ? await listReports(token, cursor) : await listModerated(token, state, cursor)
      const next = data.reportes || data.contenidos
      setItems(previous => [...previous, ...next.filter(item => !previous.some(old =>
        tab === 'Reportes' ? old.id === item.id : old.clave === item.clave))])
      setCursor(data.siguiente)
    } catch (failure) { setError(failure.message) }
    finally { paging.current = false; setMore(false) }
  }

  return <section aria-label="Moderación del Foro" className="space-y-5">
    <header className={banner}>
      <p className={eyebrow}>Revisión de la comunidad</p>
      <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Moderación del Foro</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">Aprueba o rechaza publicaciones y comentarios nuevos; las ediciones vuelven a revisión. Los motivos de rechazo se notifican solo a su autor. También puedes atender reportes. Nada modifica Facebook.</p>
    </header>
    <nav aria-label="Estados de moderación" className="flex flex-wrap gap-2">
      {['Por aprobar', 'Reportes', 'Rechazados', 'Ocultos', 'Retirados'].map(name => <button key={name} type="button" disabled={more} aria-pressed={tab === name}
        onClick={() => { setTab(name); setNotice('') }} className={ghost + (tab === name ? ' !bg-[#F5EDF3]' : '')}>{name}</button>)}
      <button type="button" disabled={loading || more} className={ghost} onClick={() => setAttempt(value => value + 1)}>Actualizar moderación</button>
    </nav>
    {notice && <p role="status" className="rounded-xl bg-[#EEF3E9] p-4 text-sm text-[#3E623A]">{notice}</p>}
    {loading && <p role="status" className={card}>Cargando moderación…</p>}
    {error && <div className={card}><p role="alert" className="text-sm text-[#A02C41]">{error}</p>
      <button type="button" disabled={more || loading} className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar moderación</button></div>}
    {!loading && !error && items.length === 0 && <p role="status" className={card}>{tab === 'Por aprobar' ? 'No hay publicaciones ni comentarios por aprobar.' : tab === 'Reportes' ? 'No hay reportes pendientes.' : `No hay contenidos ${tab.toLowerCase()}.`}</p>}
    {!loading && items.map(item => {
      const content = item.contenido || item
      return <article key={item.contenido ? item.id : item.clave} className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-[#581E4B]">{content.tipo === 'publicacion' ? 'Publicación' : 'Comentario'} #{content.id} · {content.autor}</h3>
          <span className={pill}>{content.estado}</span>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#40373C]">{content.texto}</p>
        {content.contexto && <aside className="mt-3 rounded-xl bg-[#F5F0F5] p-3">
          <p className="text-xs font-semibold text-[#581E4B]">Publicación de contexto · {content.estado_publicacion}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{content.contexto}</p>
        </aside>}
        <p className="mt-3 text-xs text-[#766C72]">{content.total_reportes} reportes pendientes sobre este contenido.</p>
        {item.contenido && <aside className="mt-3 rounded-xl border border-[#ECE4E7] p-3">
          <p className="text-sm font-semibold text-[#581E4B]">Motivo: {item.motivo}</p>
          <time dateTime={item.creada_en} className="mt-1 block text-xs text-[#766C72]">{new Date(item.creada_en).toLocaleString('es-MX')}</time>
          {item.detalle && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{item.detalle}</p>}
          {item.texto_reportado !== content.texto && <div className="mt-3">
            <p className="text-xs font-semibold text-[#581E4B]">El contenido cambió desde el reporte. Texto reportado:</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{item.texto_reportado}</p>
          </div>}
        </aside>}
        <DecisionForm key={`${content.tipo}:${content.id}:${content.version}`} token={token} content={content} onChanged={() => {
          setNotice('Decisión guardada. El estado del contenido se actualizó.')
          setAttempt(value => value + 1)
        }} />
      </article>
    })}
    {!loading && cursor && <button type="button" className={ghost} disabled={more} onClick={loadMore}>{more ? 'Cargando…' : 'Ver más resultados'}</button>}
  </section>
}
