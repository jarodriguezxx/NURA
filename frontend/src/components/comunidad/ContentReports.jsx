import { useEffect, useRef, useState } from 'react'
import { listReports } from '../../services/moderacion.js'
import { ghost } from '../ui.js'

export default function ContentReports({ token, content }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const writing = useRef(false)

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    setError('')
    setItems([])
    setCursor(null)
    listReports(token, null, content.tipo, content.id)
      .then(data => { if (active) { setItems(data.reportes); setCursor(data.siguiente) } })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, content.tipo, content.id, content.version, open, attempt])

  async function more() {
    if (writing.current) return
    writing.current = true
    setLoading(true)
    setError('')
    try {
      const data = await listReports(token, cursor, content.tipo, content.id)
      setItems(previous => [...previous, ...data.reportes.filter(item => !previous.some(old => old.id === item.id))])
      setCursor(data.siguiente)
    } catch (failure) { setError(failure.message) }
    finally { writing.current = false; setLoading(false) }
  }

  return <div className="mt-3">
    <button type="button" className={ghost} aria-expanded={open} disabled={loading} onClick={() => setOpen(value => !value)}>
      {open ? 'Cerrar reportes' : `Ver reportes (${content.total_reportes})`}
    </button>
    {open && <div className="mt-3 space-y-3">
      {loading && <p role="status" className="text-sm">Cargando reportes…</p>}
      {error && <div><p role="alert" className="text-sm text-[#A02C41]">{error}</p>
        <button type="button" className={ghost} disabled={loading} onClick={() => setAttempt(value => value + 1)}>Reintentar reportes</button></div>}
      {items.map(item => <aside key={item.id} className="rounded-xl border border-[#ECE4E7] p-3">
        <p className="text-sm font-semibold text-[#581E4B]">Motivo: {item.motivo}</p>
        <time dateTime={item.creada_en} className="mt-1 block text-xs text-[#766C72]">{new Date(item.creada_en).toLocaleString('es-MX')}</time>
        {item.detalle && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{item.detalle}</p>}
        {item.texto_reportado !== content.texto && <div className="mt-3">
          <p className="text-xs font-semibold text-[#581E4B]">El contenido cambió desde el reporte. Texto reportado:</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#766C72]">{item.texto_reportado}</p>
        </div>}
      </aside>)}
      {cursor && <button type="button" className={ghost} disabled={loading} onClick={more}>Ver más reportes de este contenido</button>}
    </div>}
  </div>
}
