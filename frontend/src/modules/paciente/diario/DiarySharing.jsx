import { useEffect, useState } from 'react'
import { changeDiaryPermission, diaryPermissions } from '../../../services/diario.js'

export default function DiarySharing({ token, entryId, onChange }) {
  const [specialists, setSpecialists] = useState([])
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    diaryPermissions(token, entryId).then(data => { if (active) { setSpecialists(data.especialistas); setNotice(data.aviso || '') } })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, entryId, retry])
  async function change(specialist, autorizar) {
    setBusy(true); setError('')
    try {
      const data = await changeDiaryPermission(token, entryId, specialist.id, autorizar)
      setSpecialists(data.especialistas)
      setNotice(data.aviso || '')
      onChange(data.especialistas.some(item => item.autorizada))
      setConfirming(null)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <section className="mt-6 border-t border-[#ECE4E7] pt-5" aria-labelledby="diary-sharing-title">
    <h4 id="diary-sharing-title" className="font-semibold text-[#581E4B]">Quién puede consultar este registro</h4>
    {loading ? <p role="status" className="mt-3 text-sm">Consultando permisos…</p> : <>
      {!specialists.length && !error && <p className="mt-3 text-sm text-[#766C72]">{notice || 'No hay una nutrióloga activa disponible para compartir este registro.'}</p>}
      {specialists.map(specialist => <div key={specialist.id} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm font-semibold">{specialist.nombre} · {specialist.rol}</p>
          <p className="mt-1 text-xs text-[#766C72]">{specialist.autorizada ? 'Acceso de lectura autorizado a este registro.' : 'Sin acceso a este registro.'}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => specialist.autorizada ? change(specialist, false) : setConfirming(specialist)} className="rounded-xl border border-[#D6CDD3] px-4 py-2.5 text-sm font-semibold text-[#581E4B] disabled:opacity-60">
          {specialist.autorizada ? 'Dejar de compartir' : 'Compartir con mi nutrióloga'}
        </button>
      </div>)}
      {confirming && <div className="mt-4 rounded-xl bg-[#FCFAF2] p-4">
        <p className="text-sm">¿Autorizar a {confirming.nombre} para consultar todas las respuestas de este registro y sus futuras correcciones? Podrás retirar el acceso cuando quieras.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => change(confirming, true)} className="agenda-primary">{busy ? 'Guardando…' : 'Confirmar compartir'}</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(null)} className="text-sm text-[#581E4B]">Cancelar</button>
        </div>
      </div>}
    </>}
    {error && <div className="mt-3"><p role="alert" className="text-sm text-[#A02C41]">{error}</p><button type="button" disabled={busy} onClick={() => setRetry(value => value + 1)} className="mt-2 text-sm underline">Volver a consultar permisos</button></div>}
  </section>
}
