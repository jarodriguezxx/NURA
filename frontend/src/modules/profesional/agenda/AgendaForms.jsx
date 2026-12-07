import { useEffect, useState } from 'react'
import { getCounterproposalSlots, getReagendaSlots } from '../../../services/agenda.js'
import { dateKey, localDateTimeToUtc, todayKey } from '../../paciente/agenda/agendaModel.js'
import TimePicker from '../../paciente/agenda/TimePicker.jsx'
import '../../paciente/agenda/agenda.css'
import { ZONA_ETIQUETA } from '../../../components/zonaHoraria.js'

const msg = (event, text) => event.target.setCustomValidity(text)
const clearMsg = event => event.target.setCustomValidity('')

export function SlotForm({ appointment, token, zone, source = 'reagenda', allowManual = false, onSubmit, onClose, title = 'Proponer otro horario', submitLabel = 'Enviar propuesta' }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [type, setType] = useState('bloque')
  const [date, setDate] = useState(today)
  const [slots, setSlots] = useState([])
  const [start, setStart] = useState('')
  const [manualTime, setManualTime] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (type === 'manual') { setLoading(false); setError(''); return }
    if (!date || !zone) return
    let active = true
    setLoading(true)
    setError('')
    setStart('')
    const load = source === 'counterproposal' ? getCounterproposalSlots : getReagendaSlots
    load(token, appointment.id_cita, date, date, zone)
      .then(data => { if (active) setSlots(data.horarios) })
      .catch(failure => { if (active) { setSlots([]); setError(failure.message) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appointment.id_cita, date, source, token, type, zone])

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const inicio = type === 'manual' ? localDateTimeToUtc(date, manualTime) : start
    if (!inicio) { setError('Indica una fecha y hora válidas en tu zona local.'); return }
    setSaving(true)
    setError('')
    try { await onSubmit(allowManual ? { inicio_utc: inicio, tipo: type } : inicio) }
    catch (failure) { setError(failure.message) }
    finally { setSaving(false) }
  }

  return <form className="agenda-inline-form" onSubmit={submit}>
    <h4>{title}</h4>
    {allowManual && <label className="agenda-flow-label">Tipo de horario<select value={type} onChange={event => { setType(event.target.value); setStart(''); setManualTime(''); setError('') }}>
      <option value="bloque">Bloque disponible</option><option value="manual">Horario manual</option>
    </select></label>}
    <label className="agenda-flow-label">Fecha propuesta<input type="date" min={today} value={date} required
      onInvalid={e => msg(e, 'Selecciona una fecha propuesta.')} onInput={clearMsg}
      onChange={event => { clearMsg(event); setDate(event.target.value) }} /></label>
    {type === 'manual'
      ? <label className="agenda-flow-label">{ZONA_ETIQUETA}<input type="time" required value={manualTime}
          onInvalid={e => msg(e, 'Selecciona una hora propuesta.')} onInput={clearMsg}
          onChange={event => { clearMsg(event); setManualTime(event.target.value) }} /></label>
      : <>
        {loading && <p role="status">Consultando bloques…</p>}
        {!loading && !error && !slots.length && <p role="status">No hay bloques disponibles en esa fecha.</p>}
        {!loading && slots.length > 0 && <TimePicker value={start} onChange={setStart} slots={slots} />}
      </>}
    {allowManual && type === 'manual' && <p className="agenda-field-hint">La propuesta conserva la modalidad y duración de la cita; debe quedar fuera de los horarios y disponibilidad ya registrados.</p>}
    {error && <p role="alert" className="agenda-form-error">{error}</p>}
    <div className="agenda-inline-actions">
      <button type="submit" className="agenda-primary" disabled={!(type === 'manual' ? manualTime : start) || (type !== 'manual' && loading) || saving}>{saving ? 'Enviando…' : submitLabel}</button>
      <button type="button" className="agenda-outline" onClick={onClose}>Cerrar</button>
    </div>
  </form>
}

export function CounterproposalForm({ appointment, token, zone, onSubmit, onClose }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [type, setType] = useState('bloque')
  const [date, setDate] = useState(today)
  const [start, setStart] = useState('')
  const [reason, setReason] = useState('')
  const [modality, setModality] = useState('')
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (type !== 'bloque' || !date || !zone) return
    let active = true
    setLoading(true)
    setError('')
    setStart('')
    getCounterproposalSlots(token, appointment.id_cita, date, date, zone)
      .then(data => { if (active) setSlots(data.horarios) })
      .catch(failure => { if (active) { setSlots([]); setError(failure.message) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appointment.id_cita, date, token, type, zone])

  async function submit(event) {
    event.preventDefault()
    if (saving || !reason.trim()) return
    const inicio = type === 'bloque' ? start : localDateTimeToUtc(date, start)
    if (!inicio) { setError('Indica una fecha y hora válidas en tu zona local.'); return }
    setSaving(true)
    setError('')
    try { await onSubmit({ motivo: reason.trim(), tipo: type, inicio_utc: inicio, modalidad: modality }) }
    catch (failure) { setError(failure.message) }
    finally { setSaving(false) }
  }

  return <form className="agenda-inline-form" onSubmit={submit}>
    <h4>Rechazar y proponer otro horario</h4>
    <label className="agenda-flow-label">Modalidad propuesta<select required value={modality} onChange={event => setModality(event.target.value)}>
      <option value="">Selecciona la modalidad</option><option value="presencial">Presencial</option><option value="virtual">En línea</option>
    </select></label>
    <label className="agenda-flow-label">Motivo<textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
    <label className="agenda-flow-label">Tipo de propuesta<select value={type} onChange={event => { setType(event.target.value); setStart('') }}>
      <option value="bloque">Bloque disponible</option><option value="manual">Otro horario</option>
    </select></label>
    <label className="agenda-flow-label">Fecha propuesta<input type="date" min={today} required value={date}
      onInvalid={e => msg(e, 'Selecciona una fecha propuesta.')} onInput={clearMsg}
      onChange={event => { clearMsg(event); setDate(event.target.value) }} /></label>
    {type === 'bloque' ? <>
      {loading && <p role="status">Consultando bloques…</p>}
      {!loading && !error && !slots.length && <p role="status">No hay bloques libres para esa fecha.</p>}
      {!loading && slots.length > 0 && <TimePicker value={start} onChange={setStart} slots={slots} />}
    </> : <label className="agenda-flow-label">Hora local<input type="time" required value={start} onChange={event => setStart(event.target.value)} /></label>}
    <p className="text-xs leading-5 text-[#766C72]">La paciente recibirá el horario y la modalidad que propones; la duración se conserva. La hora usa {zone}.</p>
    {error && <p role="alert" className="text-[#A02C41]">{error}</p>}
    <div className="agenda-inline-actions">
      <button type="submit" className="agenda-primary" disabled={saving || loading || !reason.trim() || !start || !modality}>{saving ? 'Enviando…' : 'Enviar propuesta'}</button>
      <button type="button" className="agenda-outline" onClick={onClose}>Cerrar</button>
    </div>
  </form>
}
