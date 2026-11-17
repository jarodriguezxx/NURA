import { useId, useRef, useState } from 'react'
import { reportContent } from '../../services/moderacion.js'
import { ghost, input, label, primary } from '../ui.js'

const reasons = ['Acoso o discriminación', 'Spam o publicidad', 'Datos personales', 'Contenido inapropiado', 'Otro']

export default function Reportar({ token, type, id }) {
  const prefix = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(reasons[0])
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const writing = useRef(false)
  async function submit(event) {
    event.preventDefault()
    if (writing.current) return
    writing.current = true
    setBusy(true)
    setError('')
    try {
      const result = await reportContent(token, type, id, { motivo: reason, detalle: detail })
      setNotice(result.mensaje)
      setOpen(false)
      setDetail('')
    } catch (failure) { setError(failure.message) }
    finally { writing.current = false; setBusy(false) }
  }
  return <div className="mt-3">
    <details>
      <summary className="w-fit cursor-pointer py-2 text-xs font-semibold text-[#581E4B]">Opciones de {type === 'publicacion' ? 'publicación' : 'comentario'}</summary>
      <button type="button" className={ghost} onClick={() => { setOpen(true); setNotice('') }}>Reportar {type === 'publicacion' ? 'publicación' : 'comentario'}</button>
    </details>
    {notice && <p role="status" className="mt-2 text-sm text-[#3E623A]">{notice}</p>}
    {open && <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border border-[#D6CDD3] bg-[#FCFAF2] p-4" aria-label="Reportar contenido">
      <label className={label} htmlFor={prefix + '-reason'}>Motivo del reporte</label>
      <select id={prefix + '-reason'} className={input} disabled={busy} value={reason} onChange={event => setReason(event.target.value)}>
        {reasons.map(value => <option key={value}>{value}</option>)}
      </select>
      <label className={label} htmlFor={prefix + '-detail'}>Explicación {reason === 'Otro' ? '(obligatoria)' : '(opcional)'}</label>
      <textarea id={prefix + '-detail'} rows={3} maxLength={500} className={input} disabled={busy} value={detail} onChange={event => setDetail(event.target.value)} />
      <p className="text-xs leading-5 text-[#766C72]">La nutrióloga revisará el reporte. No se muestra públicamente quién reportó y el contenido no se oculta automáticamente.</p>
      {error && <p role="alert" className="text-sm text-[#A02C41]">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primary + ' disabled:opacity-60'} disabled={busy || (reason === 'Otro' && detail.trim().length < 3)}>{busy ? 'Enviando…' : 'Enviar reporte'}</button>
        <button type="button" className={ghost} disabled={busy} onClick={() => setOpen(false)}>Cancelar reporte</button>
      </div>
    </form>}
  </div>
}
