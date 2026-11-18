import { useId, useRef, useState } from 'react'
import { moderationContent, moderationDecision } from '../../services/moderacion.js'
import { ghost, input, label, primary } from '../ui.js'

export function DecisionForm({ token, content, onChanged }) {
  const prefix = useId()
  const [reason, setReason] = useState('')
  const [action, setAction] = useState(content.estado === 'Pendiente' ? 'aprobar' : content.estado === 'Visible' ? 'mantener' : 'restaurar')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const writing = useRef(false)
  const actions = content.estado === 'Pendiente' ? [['aprobar', 'Aprobar'], ['rechazar', 'Rechazar']]
    : content.estado === 'Visible' ? [['mantener', 'Mantener'], ['ocultar', 'Ocultar'], ['retirar', 'Retirar']]
    : content.estado === 'Oculto' ? [['restaurar', 'Restaurar'], ['retirar', 'Retirar']] : [['restaurar', 'Restaurar']]
  const needsReason = action !== 'aprobar' && action !== 'restaurar'

  async function submit(event) {
    event.preventDefault()
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = await moderationDecision(token, content.tipo, content.id, { accion: action, version: content.version,
        ...(needsReason ? { motivo: reason } : {}) })
      setNotice('Decisión guardada. El estado del contenido se actualizó.')
      onChanged?.(saved)
    } catch (failure) { setError(failure.message) }
    finally { writing.current = false; setBusy(false) }
  }

  return <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-[#D6CDD3] bg-[#FCFAF2] p-4" aria-label="Decidir moderación">
    <label className={label} htmlFor={prefix + '-action'}>Acción</label>
      <select id={prefix + '-action'} className={input} disabled={busy} value={action} onChange={event => setAction(event.target.value)}>
        {actions.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    {needsReason && <>
      <label className={label} htmlFor={prefix + '-reason'}>Motivo de la decisión</label>
      <textarea id={prefix + '-reason'} className={input} disabled={busy} rows={3} minLength={3} maxLength={500} required value={reason} onChange={event => setReason(event.target.value)} />
    </>}
    <p className="text-xs leading-5 text-[#766C72]">Aprobar hace visible el contenido. Rechazar muestra una tarjeta genérica a los demás y envía el motivo solo al autor. Ocultar o retirar conserva el historial privado.</p>
    {error && <p role="alert" className="text-sm text-[#A02C41]">{error}</p>}
    {notice && <p role="status" className="text-sm text-[#3E623A]">{notice}</p>}
    <button type="submit" disabled={busy || (needsReason && reason.trim().length < 3)} className={primary + ' disabled:opacity-60'}>{busy ? 'Guardando…' : 'Guardar decisión'}</button>
  </form>
}

export default function ModerateContent({ token, type, id, onChanged }) {
  const [content, setContent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try { setContent(await moderationContent(token, type, id)) }
    catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <div className="mt-3">
    <button type="button" disabled={busy} className={ghost} onClick={load}>{busy ? 'Cargando…' : content ? 'Actualizar moderación' : `Moderar ${type === 'publicacion' ? 'publicación' : 'comentario'}`}</button>
    {error && <p role="alert" className="mt-2 text-sm text-[#A02C41]">{error}</p>}
    {notice && <p role="status" className="mt-2 text-sm text-[#3E623A]">{notice}</p>}
    {content && <DecisionForm key={`${content.id}:${content.version}`} token={token} content={content} onChanged={saved => { setContent(saved); setNotice('Decisión guardada.'); onChanged?.(saved) }} />}
  </div>
}
