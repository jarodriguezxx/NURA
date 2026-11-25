import { useEffect, useRef, useState } from 'react'
import { listModerationQueue, moderationStateLabel } from '../../../services/moderacion.js'
import { DecisionForm } from '../../../components/comunidad/ModerationActions.jsx'
import ContentReports from '../../../components/comunidad/ContentReports.jsx'
import ForumTagsManager from '../../../components/comunidad/ForumTagsManager.jsx'
import { banner, card, eyebrow, ghost, pill } from '../../../components/ui.js'

export default function Moderacion({ token }) {
  const [tab, setTab] = useState('Pendientes por aprobar')
  const [items, setItems] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const paging = useRef(false)
  const group = tab === 'Pendientes por aprobar' ? 'pendientes' : 'otros'

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setItems([])
    setCursor(null)
    listModerationQueue(token, group).then(data => { if (active) { setItems(data.contenidos); setCursor(data.siguiente) } })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, group, attempt])

  async function loadMore() {
    if (paging.current) return
    paging.current = true
    setMore(true)
    setError('')
    try {
      const data = await listModerationQueue(token, group, cursor)
      setItems(previous => [...previous, ...data.contenidos.filter(item => !previous.some(old => old.clave === item.clave))])
      setCursor(data.siguiente)
    } catch (failure) { setError(failure.message) }
    finally { paging.current = false; setMore(false) }
  }

  return <section aria-label="Moderación del Foro" className="space-y-5">
    <header className={banner}>
      <p className={eyebrow}>Revisión de la comunidad</p>
      <h2 className="mt-3 font-serif text-3xl font-semibold text-[#581E4B]">Moderación del Foro</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6F636B]">Revisa publicaciones, comentarios y reportes pendientes. Puedes aprobar el contenido o quitarlo con un motivo privado para su autor. En Otros se conserva lo no aprobado o quitado, que puedes volver a aprobar. Nada modifica Facebook.</p>
    </header>
    <ForumTagsManager token={token} onChanged={() => setAttempt(value => value + 1)} />
    <nav aria-label="Estados de moderación" className="flex flex-wrap gap-2">
      {['Pendientes por aprobar', 'Otros'].map(name => <button key={name} type="button" disabled={more} aria-pressed={tab === name}
        onClick={() => { setTab(name); setNotice('') }} className={ghost + (tab === name ? ' !bg-[#F5EDF3]' : '')}>{name}</button>)}
      <button type="button" disabled={loading || more} className={ghost} onClick={() => setAttempt(value => value + 1)}>Actualizar moderación</button>
    </nav>
    {notice && <p role="status" className="rounded-xl bg-[#EEF3E9] p-4 text-sm text-[#3E623A]">{notice}</p>}
    {loading && <p role="status" className={card}>Cargando moderación…</p>}
    {error && <div className={card}><p role="alert" className="text-sm text-[#A02C41]">{error}</p>
      <button type="button" disabled={more || loading} className={ghost + ' mt-3'} onClick={() => setAttempt(value => value + 1)}>Reintentar moderación</button></div>}
    {!loading && !error && items.length === 0 && <p role="status" className={card}>{group === 'pendientes' ? 'No hay publicaciones, comentarios ni reportes por revisar.' : 'No hay contenidos no aprobados o quitados.'}</p>}
    {!loading && items.map(content => {
      return <article key={content.clave} className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-[#581E4B]">{content.tipo === 'publicacion' ? 'Publicación' : 'Comentario'} #{content.id} · {content.autor}</h3>
          <span className={pill}>{moderationStateLabel(content.estado)}</span>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#40373C]">{content.texto}</p>
        {content.contexto && <aside className="mt-3 rounded-xl bg-[#F5F0F5] p-3">
          <p className="text-xs font-semibold text-[#581E4B]">Publicación de contexto · {moderationStateLabel(content.estado_publicacion)}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{content.contexto}</p>
        </aside>}
        <p className="mt-3 text-xs text-[#766C72]">{content.total_reportes} reportes pendientes sobre este contenido.</p>
        {content.total_reportes > 0 && <ContentReports key={`reports:${content.tipo}:${content.id}:${content.version}`} token={token} content={content} />}
        <DecisionForm key={`decision:${content.tipo}:${content.id}:${content.version}`} token={token} content={content} onChanged={() => {
          setNotice('Decisión guardada. El estado del contenido se actualizó.')
          setAttempt(value => value + 1)
        }} />
      </article>
    })}
    {!loading && cursor && <button type="button" className={ghost} disabled={more} onClick={loadMore}>{more ? 'Cargando…' : 'Ver más resultados'}</button>}
  </section>
}
