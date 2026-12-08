import RescheduleRejectionNotice from '../../../components/RescheduleRejectionNotice.jsx'
import { uploadLimitMB } from '../../../services/uploadLimits.js'
import { useEffect, useRef, useState } from 'react'
import {
  IconArrowRight, IconBell, IconBrain, IconCalendarEvent, IconChevronLeft,
  IconChevronRight, IconClock, IconLeaf, IconVideo, IconMapPin, IconX, IconRefresh,
} from '@tabler/icons-react'
import { ZONA_ETIQUETA, ZONA_HORARIA } from '../../../components/zonaHoraria.js'
import {
  appointmentDate, appointmentEnd, appointmentTime, bookingDateError, calendarDays,
  canCancelAppointment, canRequestReschedule, citasParaCalendario, dateKey, displayDeadline,
  isUpcoming, isWorkflowWithinThreeDays, parseDate, sortedAppointments, specialtyLabel, specialtyType,
  statusLabel, todayKey, latestRejectedReschedules, rescheduleRejectionMessage,
} from './agendaModel.js'
import {
  getAppointmentNotices, saveAppointmentNotices, appointmentDetail, cancelAppointment, conference, createReagenda, decideCounterproposal,
  decideReagenda, getAppointmentPayment, getMeetRetirement, getReagendaSlots,
  listCounterproposals, listReagendas, listSlots, uploadAppointmentReceipt, virtualAccess,
} from '../../../services/agenda.js'
import AgendaActivitySessions, { useActivitySessions, useAgendaRefresh } from '../../../components/AgendaActivitySessions.jsx'
import CalendarioRejilla, {
  CalendarioLeyenda, dotDisponibilidad, dotSesion,
} from '../../../components/CalendarioRejilla.jsx'
import DetalleDiaMovil, { usePanelDia } from '../../../components/DetalleDiaMovil.jsx'
import { actionableChanges, actionablePayments } from '../inicio/inicioModel.js'
import TimePicker from './TimePicker.jsx'
import './agenda.css'

const longDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(key))
const shortDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(key))
const workflowTime = (value, zone) => new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}),
}).format(new Date(value))
const specialistOf = (appointment, specialists) => specialists.find(person => person.id_especialista === appointment.id_especialista)
const category = (appointment, specialists) => specialistOf(appointment, specialists) ? specialtyType(specialistOf(appointment, specialists).especialidad) : ''
const titleOf = (appointment, specialists) => specialistOf(appointment, specialists) ? `Consulta de ${specialtyLabel(specialistOf(appointment, specialists).especialidad).toLowerCase()}` : 'Consulta'
const clabeDemoVisible = '•••• •••• •••• ••0000'

function SpecialtyIcon({ specialty }) {
  const Icon = specialty === 'nutricion' ? IconLeaf : specialty === 'psicologia' ? IconBrain : IconCalendarEvent
  return <span className={`agenda-specialty-icon ${specialty}`}><Icon size={25} stroke={1.5} aria-hidden="true" /></span>
}

function Status({ status }) {
  const text = statusLabel(status)
  return <span className={`agenda-status ${['pendiente', 'pendiente_pago', 'preparando', 'vencida', 'fallida'].includes(status) ? 'pending' : status === 'cancelada' ? 'cancelled' : ''}`}>{text}</span>
}

function expiredRequest(item) {
  return item.estado === 'pendiente' && (
    !item.solicitud_vence || new Date(item.solicitud_vence).getTime() <= Date.now()
    || new Date(item.inicio_utc).getTime() <= Date.now()
  )
}

function AppointmentFacts({ appointment }) {
  const Icon = appointment.modalidad === 'virtual' ? IconVideo : IconMapPin
  return <dl className="agenda-facts">
    <div><dt><IconCalendarEvent size={21} aria-label="Fecha" /></dt><dd className="agenda-date-label">{longDate(appointmentDate(appointment))}</dd></div>
    <div><dt><IconClock size={21} aria-label="Horario" /></dt><dd>{appointmentTime(appointment)} – {appointmentEnd(appointment)} · {appointment.zona_horaria}</dd></div>
    <div><dt><Icon size={21} aria-label="Modalidad" /></dt><dd>{appointment.modalidad === 'virtual' ? 'En línea' : appointment.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</dd></div>
    {appointment.modalidad === 'presencial' && <div><dt>Consultorio</dt><dd>{appointment.ubicacion} · {appointment.direccion}</dd></div>}
    {appointment.precio_centavos > 0 && <div><dt>Importe</dt><dd>{new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(appointment.precio_centavos / 100)}</dd></div>}
  </dl>
}

function PaymentPanel({ appointment, token, onRefresh }) {
  const [payment, setPayment] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [file, setFile] = useState(null)
  const transferenciaDemo = Boolean(payment?.transferencia && import.meta.env.DEV
    && payment.transferencia.banco === 'Banco de prueba' && payment.transferencia.titular === 'NURA Demostración')

  useEffect(() => {
    let active = true
    getAppointmentPayment(token, appointment.id_cita).then(value => { if (active) setPayment(value) })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appointment.id_cita, token, appointment.estado_pago])

  if (!appointment.precio_centavos) return null
  const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
  const canUpload = appointment.estado === 'pendiente_pago'
    && ['pendiente', 'reemplazo'].includes(payment?.estado_pago)

  async function submit(event) {
    event.preventDefault()
    if (!file || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await uploadAppointmentReceipt(token, appointment.id_cita, file)
      setFile(null)
      setPayment(await getAppointmentPayment(token, appointment.id_cita))
      setNotice('Comprobante enviado. La especialista revisará el pago.')
      onRefresh()
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return <section className="agenda-payment-panel" aria-labelledby="appointment-payment-title">
    <h3 id="appointment-payment-title">Pago de la cita</h3>
    <p className="agenda-muted">Importe acordado · {money.format(appointment.precio_centavos / 100)}</p>
    {loading && <p role="status" className="agenda-muted">Consultando el estado del pago…</p>}
    {payment && <>
      <p className="agenda-payment-state" role="status">{{
        pendiente: 'Pago pendiente', revision: 'Comprobante en revisión',
        reemplazo: 'Se necesita otro comprobante', confirmado: 'Pago confirmado',
        cancelado: 'Pago cancelado junto con la cita',
        transferido: 'El pago se trasladó a la cita reagendada',
      }[payment.estado_pago] || 'Sin pago requerido'}</p>
      {payment.pago_vence && <p className="agenda-muted">La reserva vence {displayDeadline(payment.pago_vence)}.</p>}
      {payment.comprobante_motivo && <p className="agenda-field-hint">Motivo: {payment.comprobante_motivo}</p>}
      {payment.transferencia && <>
        {transferenciaDemo && <p className="agenda-muted">Datos de prueba · No realices transferencias con estos datos.</p>}
        {payment.transferencia.datos_cambiaron && (
          <p className="agenda-form-error" role="alert">
            La cuenta cambió después de generar esta reserva. Esta reserva conserva los datos que se emitieron para ella; usa exactamente la cuenta mostrada aquí o confirma con la nutrióloga antes de transferir.
          </p>
        )}
        {payment.transferencia.sin_snapshot && (
          <p className="agenda-form-error" role="alert">
            Esta reserva no conserva una copia verificable de los datos emitidos originalmente. Los datos mostrados pueden ser actuales; confirma la cuenta con la nutrióloga antes de transferir.
          </p>
        )}
        <dl className="agenda-transfer-details">
        <div><dt>Banco</dt><dd>{payment.transferencia.banco}</dd></div>
        <div><dt>Titular</dt><dd>{payment.transferencia.titular}</dd></div>
        <div><dt>CLABE</dt><dd>{transferenciaDemo ? clabeDemoVisible : payment.transferencia.clabe}</dd></div>
        <div><dt>Referencia</dt><dd>{payment.transferencia.referencia}</dd></div>
        </dl>
      </>}
      {canUpload && <form className="agenda-inline-form" onSubmit={submit}>
        {!payment.transferencia && <p className="agenda-form-error" role="alert">No están configurados los datos de transferencia. Contacta a la especialista.</p>}
        <label htmlFor={`payment-file-${appointment.id_cita}`}>Anexar pago (PNG, JPG o PDF; máximo {uploadLimitMB()} MB)</label>
        <input id={`payment-file-${appointment.id_cita}`} type="file" accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf"
          required onChange={event => setFile(event.target.files?.[0] || null)} />
        {payment.comprobante_nombre && <p className="agenda-muted">Último archivo: {payment.comprobante_nombre}</p>}
        <button type="submit" className="agenda-primary" disabled={busy || !file || !payment.transferencia}>
          {busy ? 'Enviando…' : payment.estado_pago === 'reemplazo' ? 'Anexar nuevo comprobante' : 'Anexar pago'}
        </button>
      </form>}
    </>}
    {notice && <p role="status" className="agenda-field-hint">{notice}</p>}
    {error && <p role="alert" className="agenda-form-error">{error}</p>}
  </section>
}

function Modal({ title, children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    const opener = document.activeElement
    element.showModal()
    function keepFocus(event) {
      if (event.key !== 'Tab') return
      const controls = [...element.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter(control => control.getClientRects().length)
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    element.addEventListener('keydown', keepFocus)
    return () => {
      element.removeEventListener('keydown', keepFocus)
      element.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  return <dialog ref={ref} className="agenda-dialog" aria-labelledby="agenda-dialog-title" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="agenda-dialog-heading">
      <h2 id="agenda-dialog-title">{title}</h2>
      <button className="agenda-icon-button" onClick={onClose} aria-label="Cerrar ventana"><IconX size={22} /></button>
    </div>
    {children}
  </dialog>
}

function RescheduleForm({ appointment, token, zone, onSubmit, onClose }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [date, setDate] = useState(today)
  const [slots, setSlots] = useState([])
  const [start, setStart] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!date || !zone) return
    let active = true
    setLoading(true)
    setError('')
    setStart('')
    getReagendaSlots(token, appointment.id_cita, date, date, zone)
      .then(data => { if (active) setSlots(data.horarios) })
      .catch(failure => { if (active) { setSlots([]); setError(failure.message) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appointment.id_cita, date, token, zone])

  async function submit(event) {
    event.preventDefault()
    if (!start || saving) return
    setSaving(true)
    setError('')
    try { await onSubmit(start) }
    catch (failure) { setError(failure.message) }
    finally { setSaving(false) }
  }

  return <form className="agenda-inline-form" onSubmit={submit}>
    <h3>Proponer otro horario</h3>
    <p className="agenda-muted">Elige un bloque libre. La otra parte tendrá que aceptarlo.</p>
    <label htmlFor="reagenda-date">Fecha propuesta</label>
    <input id="reagenda-date" type="date" min={today} value={date} onChange={event => setDate(event.target.value)} />
    {loading && <p role="status" className="agenda-muted">Consultando horarios…</p>}
    {!loading && !error && !slots.length && <p role="status" className="agenda-muted">No hay bloques disponibles para esa fecha.</p>}
    {!loading && slots.length > 0 && <TimePicker value={start} onChange={setStart} slots={slots} />}
    {error && <p role="alert" className="agenda-form-error">{error}</p>}
    <div className="agenda-inline-actions">
      <button className="agenda-primary" type="submit" disabled={!start || loading || saving}>{saving ? 'Enviando…' : 'Enviar propuesta'}</button>
      <button className="agenda-text-button" type="button" onClick={onClose}>Cerrar</button>
    </div>
  </form>
}

function BookingForm({ specialists, initialDate, initialSpecialist, token, zone, onBook, onClose }) {
  const [form, setForm] = useState({ specialist: initialSpecialist || specialists[0]?.id_especialista || '', date: initialDate, start: '', modality: '' })
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const dateError = bookingDateError(form.date, today)
  const chosen = slots.find(slot => slot.inicio_utc === form.start)
  const specialist = specialists.find(person => person.id_especialista === Number(form.specialist))
  const tariffReady = specialist?.precio_centavos != null

  useEffect(() => {
    if (!form.specialist || dateError || !zone) return
    let active = true
    setLoading(true)
    setError('')
    setSlots([])
    listSlots(token, form.specialist, form.date, zone).then(data => {
      if (active) setSlots(data.horarios)
    }).catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, form.specialist, form.date, zone, dateError, refresh])

  function update(key, value) {
    setForm(previous => ({ ...previous, [key]: value, start: '', modality: '' }))
    setError('')
    setSaveError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (saving || uncertain || !chosen) return
    if (!chosen.modalidades?.includes(form.modality)) {
      setSaveError('Selecciona una modalidad disponible para la cita.')
      document.getElementById('agenda-modality')?.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      const booked = await onBook({ id_especialista: Number(form.specialist), inicio_utc: chosen.inicio_utc,
        modalidad: form.modality, zona_horaria: zone })
      onClose(booked)
    } catch (failure) {
      setSaveError(failure.message)
      if (failure.status === 409) {
        setForm(previous => ({ ...previous, start: '', modality: '' }))
        setRefresh(value => value + 1)
      }
      if (!failure.status) setUncertain(true)
    } finally { setSaving(false) }
  }

  return <form className="agenda-form" onSubmit={submit} noValidate>
    <p className="agenda-muted">Selecciona una especialista, fecha y bloque disponible. Horario en {ZONA_ETIQUETA}.</p>
    <label htmlFor="agenda-specialist">Especialista</label>
    <select id="agenda-specialist" value={form.specialist} onChange={event => update('specialist', Number(event.target.value))} required
      onInvalid={e => e.target.setCustomValidity('Selecciona una especialista.')} onInput={e => e.target.setCustomValidity('')}>
      {specialists.map(person => <option key={person.id_especialista} value={person.id_especialista}>{person.nombre} · {person.especialidad}</option>)}
    </select>
    <label htmlFor="agenda-date">Fecha</label>
    <input id="agenda-date" type="date" required min={today} value={form.date}
      onChange={event => { event.target.setCustomValidity(''); update('date', event.target.value) }}
      onInvalid={e => e.target.setCustomValidity('Selecciona una fecha para la cita.')}
      aria-invalid={Boolean(dateError)} />
    {dateError && <p className="agenda-field-error" role="alert">{dateError}</p>}
    <fieldset id="agenda-times" tabIndex={-1}>
      <legend>Horarios disponibles</legend>
      {loading && <p className="agenda-muted" role="status">Consultando horarios…</p>}
      {!loading && !error && !dateError && !slots.length && <p className="agenda-muted" role="status">No hay bloques disponibles en esa fecha.</p>}
      {!loading && !error && !dateError && slots.length > 0 && <TimePicker value={form.start} onChange={start => {
        const slot = slots.find(item => item.inicio_utc === start)
        setForm(previous => ({ ...previous, start, modality: slot?.modalidades.length === 1 ? slot.modalidades[0] : '' }))
      }} slots={slots} />}
    </fieldset>
    {chosen && <>
      <label htmlFor="agenda-modality">Modalidad de la cita</label>
      <select id="agenda-modality" required value={form.modality}
        onChange={event => { setForm(previous => ({ ...previous, modality: event.target.value })); setSaveError('') }}>
        <option value="">Selecciona la modalidad</option>
        {chosen.modalidades?.includes('presencial') && <option value="presencial">Presencial</option>}
        {chosen.modalidades?.includes('virtual') && <option value="virtual">En línea</option>}
      </select>
      <p className="agenda-field-hint">Elige cómo prefieres la consulta. La nutrióloga revisará tu solicitud y podrá ajustar la modalidad al aceptarla.</p>
    </>}
    {specialist && <p className="agenda-field-hint">{tariffReady
      ? specialist.precio_centavos === 0 ? 'Consulta gratuita' : `Importe · ${new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(specialist.precio_centavos / 100)}`
      : 'La especialista aún no configura su tarifa; no se puede reservar.'}</p>}
    {error && <p className="agenda-form-error" role="alert">{error}</p>}
    {saveError && <p className="agenda-form-error" role="alert">{saveError}</p>}
    {uncertain && <p className="agenda-muted">Comprueba tu lista de citas antes de volver a intentar la reserva.</p>}
    <button className="agenda-primary agenda-full" type="submit" disabled={saving || loading || uncertain || !chosen || !chosen.modalidades?.includes(form.modality) || !tariffReady}>{saving ? 'Reservando…' : 'Reservar cita'}</button>
  </form>
}

export default function PatientAgenda({ appointments, specialists, assignmentRequired = false, token, zone, loading, error, onRefresh, onBook, dialog, onDialog }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const dayPanel = usePanelDia()
  const [month, setMonth] = useState(() => { const date = parseDate(today); return new Date(date.getFullYear(), date.getMonth(), 1) })
  const [view, setView] = useState('Calendario')
  const [availabilityChoice, setAvailabilityChoice] = useState('')
  const [availableDays, setAvailableDays] = useState(null)
  const [selectedDate, setSelectedDate] = useState(today)
  const [notice, setNotice] = useState('')
  const [reminder, setReminder] = useState(null)
  const [preferenceError, setPreferenceError] = useState('')
  const [preferenceBusy, setPreferenceBusy] = useState(false)
  useEffect(() => {
    if (dialog?.kind !== 'preferences') return
    let active = true
    setReminder(null)
    setPreferenceError('')
    getAppointmentNotices(token).then(data => { if (active) setReminder(data.correo) })
      .catch(failure => { if (active) setPreferenceError(failure.message) })
    return () => { active = false }
  }, [dialog?.kind, token])

  async function guardarAvisos() {
    if (preferenceBusy || reminder === null) return
    setPreferenceBusy(true)
    setPreferenceError('')
    try {
      await saveAppointmentNotices(token, reminder, zone || ZONA_HORARIA)
      setNotice('Tus preferencias de avisos se guardaron.')
      onDialog(null)
    } catch (failure) { setPreferenceError(failure.message) }
    finally { setPreferenceBusy(false) }
  }
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [joinUrl, setJoinUrl] = useState('')
  const [joining, setJoining] = useState(false)
  const [counterproposals, setCounterproposals] = useState([])
  const [reagendas, setReagendas] = useState([])
  const workflowsRef = useRef(null)
  const [workflowLoading, setWorkflowLoading] = useState(true)
  const [workflowError, setWorkflowError] = useState('')
  const [workflowRefresh, setWorkflowRefresh] = useState(0)
  const [actionBusy, setActionBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const [retirement, setRetirement] = useState(null)
  const [showReschedule, setShowReschedule] = useState(false)
  const [confirmCancelId, setConfirmCancelId] = useState(null)
  const ordered = sortedAppointments(appointments)
  const upcoming = ordered.filter(isUpcoming)
  const dayAppointments = ordered.filter(item => appointmentDate(item) === selectedDate && item.estado !== 'cancelada')
  const next = upcoming[0]
  const pendingPayments = upcoming.filter(item => item.estado === 'pendiente_pago'
    && ['pendiente', 'reemplazo'].includes(item.estado_pago)
    && (!item.pago_vence || new Date(item.pago_vence).getTime() > Date.now()))
  const workflowNow = Date.now()
  const isRecentWorkflow = item => isWorkflowWithinThreeDays(item, workflowNow)
  const recentCounterproposals = counterproposals.filter(isRecentWorkflow)
  const recentReagendas = reagendas.filter(isRecentWorkflow)
  const pendingChanges = recentCounterproposals.filter(item => item.estado === 'pendiente' && !expiredRequest(item)).length
    + recentReagendas.filter(item => item.solicitante === 'especialista' && item.estado === 'pendiente' && !expiredRequest(item)).length
  const dayTasks = [...actionablePayments(appointments, zone), ...actionableChanges(counterproposals, reagendas, zone)]
    .filter(item => item.fecha === selectedDate)
  const rejectedChanges = latestRejectedReschedules(reagendas)
  const current = appointments.find(item => item.id_cita === dialog?.id)
  const selected = current || (detail?.id_cita === dialog?.id ? detail : null)
  const days = calendarDays(month.getFullYear(), month.getMonth())
  const close = () => onDialog(null)

  const activitySessions = useActivitySessions(token, dateKey(days[0]), dateKey(days.at(-1)))
  useAgendaRefresh(onRefresh)
  const bookableSpecialists = specialists.filter(person => person.precio_centavos != null)
  const availabilitySpecialist = bookableSpecialists.some(person => String(person.id_especialista) === availabilityChoice)
    ? availabilityChoice : String(bookableSpecialists[0]?.id_especialista || '')
  const monthStart = dateKey(new Date(month.getFullYear(), month.getMonth(), 1))
  const monthEnd = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0))
  const availabilityKey = `${availabilitySpecialist}:${monthStart}:${zone}`
  const availability = availableDays?.key === availabilityKey ? availableDays : null
  const selectedAvailable = availability?.days?.get(selectedDate) || 0

  // Índice de la rejilla compartida con el Inicio: mismas barras y selección,
  // con los colores de especialidad que ya usaba esta agenda.
  const calendarIndex = new Map()
  const citasCalendario = citasParaCalendario(ordered, specialists)
  for (const date of days) {
    const key = dateKey(date)
    const citas = citasCalendario.filter(item => appointmentDate(item) === key && item.estado !== 'cancelada')
    const sesiones = activitySessions.byDate.get(key) || []
    const disponibilidad = availability?.days?.get(key) || 0
    if (citas.length || sesiones.length || disponibilidad) {
      calendarIndex.set(key, { citas, sesiones, disponibilidad: Array(disponibilidad).fill(true) })
    }
  }

  useEffect(() => {
    if (!zone || !availabilitySpecialist) return
    let active = true
    listSlots(token, availabilitySpecialist, monthStart, zone, monthEnd)
      .then(({ horarios }) => {
        if (!active) return
        const days = new Map()
        for (const slot of horarios) {
          const date = slot.inicio_local.slice(0, 10)
          days.set(date, (days.get(date) || 0) + 1)
        }
        setAvailableDays({ key: availabilityKey, days })
      })
      .catch(() => {
        if (active) setAvailableDays({ key: availabilityKey, error: 'No pudimos consultar la disponibilidad.' })
      })
    return () => { active = false }
  }, [token, zone, monthStart, monthEnd, availabilitySpecialist, availabilityKey, appointments])

  useEffect(() => {
    let active = true
    setWorkflowLoading(true)
    setWorkflowError('')
    Promise.all([listCounterproposals(token), listReagendas(token)])
      .then(([proposals, requests]) => {
        if (!active) return
        setCounterproposals(proposals.contrapropuestas)
        setReagendas(requests.reagendas)
      })
      .catch(failure => { if (active) setWorkflowError(failure.message) })
      .finally(() => { if (active) setWorkflowLoading(false) })
    return () => { active = false }
  }, [token, workflowRefresh])

  useEffect(() => {
    if (dialog?.kind !== 'details' || !dialog.id || !zone) return
    let active = true
    appointmentDetail(token, dialog.id, zone).then(data => { if (active) setDetail(data) })
      .catch(failure => { if (active) setDetailError(failure.message) })
    setActionError('')
    setRetirement(null)
    setShowReschedule(false)
    setConfirmCancelId(null)
    return () => { active = false; setDetail(null); setDetailError(''); setJoinUrl('') }
  }, [dialog, token, zone])

  function reloadWorkflows() {
    setWorkflowRefresh(value => value + 1)
  }

  async function decideProposal(id, decision, kind) {
    const key = `${kind}-${id}`
    setActionBusy(key)
    setActionError('')
    try {
      const result = kind === 'propuesta'
        ? await decideCounterproposal(token, id, decision)
        : await decideReagenda(token, id, decision)
      setNotice(result.estado === 'preparando'
        ? 'Aceptaste el cambio. Estamos preparando una conferencia nueva; la cita anterior sigue vigente por ahora.'
                : decision === 'aceptar' ? 'El cambio quedó aceptado.' : kind === 'reagenda'
          ? (() => { const message = rescheduleRejectionMessage({ ...result, estado: 'rechazada' }, appointments.find(cita => cita.id_cita === result.id_cita_original), zone); return [message.title, message.description, message.payment].filter(Boolean).join(' ') })()
          : 'Rechazaste la propuesta de cita.')
      await onRefresh()
      await reloadWorkflows()
    } catch (failure) { setActionError(failure.message) }
    finally { setActionBusy('') }
  }

  async function cancelSelected() {
    if (!selected || actionBusy) return
    setActionBusy(`cancel-${selected.id_cita}`)
    setActionError('')
    try {
      const result = await cancelAppointment(token, selected.id_cita)
      setConfirmCancelId(null)
      setNotice('La cita quedó cancelada.')
      if (result.retiro_evento === 'pendiente') {
        try { setRetirement(await getMeetRetirement(token, selected.id_cita)) }
        catch { setRetirement({ estado: 'pendiente', requiere_verificacion: true }) }
      }
      await onRefresh()
      await reloadWorkflows()
    } catch (failure) { setActionError(failure.message) }
    finally { setActionBusy('') }
  }

  async function refreshRetirement() {
    if (!selected) return
    setActionBusy(`retiro-${selected.id_cita}`)
    setActionError('')
    try { setRetirement(await getMeetRetirement(token, selected.id_cita)) }
    catch (failure) { setActionError(failure.message) }
    finally { setActionBusy('') }
  }

  async function requestReschedule(start) {
    if (!selected || actionBusy) return
    setActionBusy(`reagenda-${selected.id_cita}`)
    setActionError('')
    try {
      const result = await createReagenda(token, selected.id_cita, { inicio_utc: start })
      setShowReschedule(false)
      setNotice(`La propuesta quedó pendiente hasta ${displayDeadline(result.solicitud_vence)}. La cita original sigue en pie.`)
      await onRefresh()
      await reloadWorkflows()
    } finally { setActionBusy('') }
  }

  async function join() {
    if (!selected || joining) return
    setJoining(true)
    setDetailError('')
    try {
      const access = await virtualAccess(token, zone)
      if (!access.citas.some(item => item.id_cita === selected.id_cita)) throw new Error('Esta cita ya no tiene acceso virtual disponible.')
      const result = await conference(token, selected.id_cita)
      setJoinUrl(result.enlace)
    } catch (failure) { setDetailError(failure.message) }
    finally { setJoining(false) }
  }

  function moved(date) {
    setSelectedDate(date)
    const parsed = parseDate(date)
    setMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1))
  }

  return <div className="patient-agenda">
    {!loading && !error && assignmentRequired && <p role="status" className="agenda-card agenda-muted">Solicita al administrador que revise tu asignación de nutrióloga para poder agendar una cita.</p>}
    {!loading && !error && <>
    <section className="agenda-card agenda-workflows" aria-label="Solicitudes y cambios">
      <div className="agenda-workflows-heading">
        <details className="agenda-workflows-disclosure" ref={workflowsRef}>
          <summary className="agenda-workflows-summary">
            <div>
              <h2 id="agenda-workflows-title" tabIndex={-1}>Solicitudes y cambios</h2>
              <p>Las propuestas necesitan una decisión antes de vencer. Aquí se ocultan las de citas con más de 3 días; se conserva el historial.</p>
            </div>
            <span className="agenda-workflows-toggle">
              <span className="agenda-workflows-toggle-open">Ver solicitudes</span>
              <span className="agenda-workflows-toggle-closed">Ocultar solicitudes</span>
              <IconChevronRight className="agenda-workflows-chevron" size={18} aria-hidden="true" />
            </span>
          </summary>
          <div className="agenda-workflows-content">
            {workflowLoading && <p className="agenda-muted" role="status">Consultando propuestas…</p>}
            {workflowError && <p className="agenda-form-error" role="alert">{workflowError}</p>}
            {actionError && <p className="agenda-form-error" role="alert">{actionError}</p>}
            {!workflowLoading && !workflowError && <div className="agenda-workflow-list">
              {recentCounterproposals.map(item => {
                const actionable = item.estado === 'pendiente' && !expiredRequest(item)
                const specialist = specialists.find(person => person.id_especialista === item.id_especialista)
                return <article className="agenda-workflow-item" key={`contra-${item.id_cita_propuesta}`}>
                  <div className="agenda-workflow-title"><div><h3>Propuesta de {specialist?.nombre || 'tu especialista'}</h3>
                    <p>{workflowTime(item.inicio_utc, zone)} · {item.modalidad === 'virtual' ? 'En línea' : item.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p></div>
                    <Status status={item.estado === 'pendiente' && !actionable ? 'vencida' : item.estado} />
                  </div>
                  <p className="agenda-muted">{item.motivo}</p>
                  {item.modalidad === 'presencial' && item.ubicacion && <p className="agenda-muted">{item.ubicacion} · {item.direccion}</p>}
                  {actionable && <p className="agenda-field-hint">Responde antes de {displayDeadline(item.solicitud_vence)}.</p>}
                  {actionable && <div className="agenda-inline-actions">
                    <button type="button" className="agenda-primary" disabled={Boolean(actionBusy)} onClick={() => decideProposal(item.id_cita_propuesta, 'aceptar', 'propuesta')}>Aceptar</button>
                    <button type="button" className="agenda-outline" disabled={Boolean(actionBusy)} onClick={() => decideProposal(item.id_cita_propuesta, 'rechazar', 'propuesta')}>Rechazar</button>
                  </div>}
                </article>
              })}
              {recentReagendas.map(item => {
                const incoming = item.solicitante === 'especialista'
                const actionable = incoming && item.estado === 'pendiente' && !expiredRequest(item)
                const original = appointments.find(appointment => appointment.id_cita === item.id_cita_original)
                const specialist = specialists.find(person => person.id_especialista === original?.id_especialista)
                return <article className="agenda-workflow-item" key={`reagenda-${item.id_reagenda}`}>
                  <div className="agenda-workflow-title"><div><h3>{incoming ? 'Cambio propuesto por tu especialista' : 'Tu propuesta de cambio'}</h3>
                    <p>{workflowTime(item.inicio_utc, zone)} · {item.modalidad === 'virtual' ? 'En línea' : item.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p></div>
                    {item.estado === 'rechazada' ? <span className="agenda-status">Cambio rechazado</span> : <Status status={expiredRequest(item) ? 'vencida' : item.estado} />}
                  </div>
                  <p className="agenda-muted">{specialist?.nombre || 'Consulta'} · Cita original {item.id_cita_original}</p>
                  <RescheduleRejectionNotice proposal={item} original={original} zone={zone} />
                  {actionable && <p className="agenda-field-hint">Al rechazar este cambio, la cita original se mantiene confirmada.</p>}
                  {item.estado === 'pendiente' && <p className="agenda-field-hint">{actionable ? `Vence ${displayDeadline(item.solicitud_vence)}.` : 'El plazo terminó o el horario propuesto ya comenzó; la agenda actualizará su estado al procesar la solicitud.'}</p>}
                  {actionable && <div className="agenda-inline-actions">
                    <button type="button" className="agenda-primary" disabled={Boolean(actionBusy)} onClick={() => decideProposal(item.id_reagenda, 'aceptar', 'reagenda')}>Aceptar cambio</button>
                    <button type="button" className="agenda-outline" disabled={Boolean(actionBusy)} onClick={() => decideProposal(item.id_reagenda, 'rechazar', 'reagenda')}>Rechazar cambio</button>
                  </div>}
                </article>
              })}
              {!recentCounterproposals.length && !recentReagendas.length && (
                <p className="agenda-muted">
                  {counterproposals.length || reagendas.length
                    ? 'No hay propuestas recientes. Las de citas con más de 3 días se ocultan de esta sección.'
                    : 'No tienes propuestas ni cambios pendientes.'}
                </p>
              )}
            </div>}
          </div>
        </details>
        <button type="button" className="agenda-text-button" onClick={() => { setWorkflowRefresh(value => value + 1); onRefresh(true) }} disabled={workflowLoading}>
          <IconRefresh size={17} aria-hidden="true" />Actualizar
        </button>
      </div>
    </section>
    </>}
    <div className="agenda-reminders"><span><IconBell size={22} stroke={1.5} aria-hidden="true" />Confirmaciones, cambios y recordatorios de citas por correo.</span><button onClick={() => onDialog({ kind: 'preferences' })}>Preferencias de avisos <IconArrowRight size={17} aria-hidden="true" /></button></div>
    {notice && <p className="agenda-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><IconX size={18} /></button></p>}
    {loading && <p role="status" className="agenda-muted">Cargando tus citas…</p>}
    {error && <p role="alert" className="agenda-form-error">{error} <button className="agenda-text-button" onClick={onRefresh}>Volver a intentar</button></p>}
    {!zone && <p role="alert" className="agenda-form-error">Tu navegador no informó una zona horaria IANA. Configúrala para usar la agenda.</p>}
    {!loading && !error && <>
    {(pendingPayments.length > 0 || pendingChanges > 0) && <section className="agenda-card agenda-attention" aria-labelledby="agenda-attention-title">
      <h2 id="agenda-attention-title">Por revisar</h2>
      {pendingPayments.map(item => <div className="agenda-attention-row" key={item.id_cita}>
        <div><strong>{item.estado_pago === 'reemplazo' ? 'Enviar nuevo comprobante' : 'Pago pendiente'}</strong>
          <p>{shortDate(appointmentDate(item))} · {appointmentTime(item)}</p></div>
        <button type="button" className="agenda-text-button" onClick={() => onDialog({ kind: 'details', id: item.id_cita })}>Ver pago <IconArrowRight size={16} aria-hidden="true" /></button>
      </div>)}
      {pendingChanges > 0 && <div className="agenda-attention-row">
        <strong>{pendingChanges === 1 ? 'Un cambio por responder' : `${pendingChanges} cambios por responder`}</strong>
        <button type="button" className="agenda-text-button" onClick={() => {
          const heading = document.getElementById('agenda-workflows-title')
          if (workflowsRef.current) workflowsRef.current.open = true
          requestAnimationFrame(() => {
            heading?.focus({ preventScroll: true })
            heading?.scrollIntoView({ block: 'start' })
          })
        }}>Revisar <IconArrowRight size={16} aria-hidden="true" /></button>
      </div>}
    </section>}
    <div className={`agenda-columns${next ? ' agenda-has-next' : ''}`}>
        {next && <section className="agenda-card agenda-later" aria-label="Próxima cita"><span className="agenda-pill">Próxima cita</span>
          <div className="agenda-appointment-title"><SpecialtyIcon specialty={category(next, specialists)} /><div><h3>{titleOf(next, specialists)}</h3><p>{specialistOf(next, specialists)?.nombre || 'Especialista no disponible'}</p></div></div>
          <div className="agenda-later-footer"><span><IconCalendarEvent size={17} aria-hidden="true" />{shortDate(appointmentDate(next))} · {appointmentTime(next)}</span><Status status={next.estado} /></div>
          <button type="button" className="agenda-text-button" onClick={() => onDialog({ kind: 'details', id: next.id_cita })}>Ver detalles <IconArrowRight size={16} aria-hidden="true" /></button>
        </section>}
      <div className="agenda-calendar-column"><section className="agenda-card agenda-calendar" aria-label="Calendario de citas y actividades">
        <div className="agenda-tabs" aria-label="Vista de la agenda">{['Calendario', 'Lista'].map(name => <button key={name} aria-pressed={view === name} className={view === name ? 'active' : ''} onClick={() => setView(name)}>{name}</button>)}</div>
        {view === 'Calendario' ? <>
          <div className="agenda-month-heading">
            <button className="agenda-icon-button" aria-label="Mes anterior" onClick={() => setMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}><IconChevronLeft size={20} /></button>
            <h2 aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(month)} {month.getFullYear()}</h2>
            <button className="agenda-icon-button" aria-label="Mes siguiente" onClick={() => setMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}><IconChevronRight size={20} /></button>
            <button className="agenda-today" onClick={() => moved(today)}>Hoy</button>
          </div>
          {bookableSpecialists.length > 1 && <label className="mb-3 block text-sm">
            Ver disponibilidad de
            <select className="ml-2 rounded-lg border border-[#D6CDD3] bg-white p-1.5" value={availabilitySpecialist}
              onChange={event => setAvailabilityChoice(event.target.value)}>
              {bookableSpecialists.map(person => <option key={person.id_especialista} value={person.id_especialista}>{person.nombre}</option>)}
            </select>
          </label>}
          {availability?.error && <p className="agenda-muted" role="status">{availability.error}</p>}
          <CalendarioRejilla month={month} today={today} selected={selectedDate} onSelectDay={(key, event) => { moved(key); dayPanel.show(event.currentTarget) }}
            porDia={calendarIndex}
            citaDots={cita => category(cita, specialists) === 'nutricion' ? 'bg-salvia-600' : undefined}
            labelFor={({ key, date, counts: c }) => `${longDate(key)} de ${date.getFullYear()}, ${c.citas} citas${c.sesiones ? `, ${c.sesiones} sesiones de actividades` : ''}${c.disponibilidad ? `, ${c.disponibilidad} horarios libres` : ''}`} />
          <CalendarioLeyenda legend={[
            { color: 'bg-salvia-600', label: 'Nutrición' },
            { color: dotSesion, label: 'Actividades' },
            { color: dotDisponibilidad, label: 'Disponibilidad' },
          ]} />
          <p className="agenda-calendar-color-help">Cada barra representa un evento según su categoría. Selecciona un día para ver el detalle.</p>
        </> : <div className="agenda-list"><h2>Tus citas</h2>
          {ordered.length ? ordered.map(item => <button key={item.id_cita} className="agenda-list-item" onClick={() => onDialog({ kind: 'details', id: item.id_cita })}>
            <SpecialtyIcon specialty={category(item, specialists)} />
            <span className="agenda-list-description"><strong>{titleOf(item, specialists)}</strong><span>{shortDate(appointmentDate(item))} · {appointmentTime(item)}</span><small>{specialistOf(item, specialists)?.nombre || 'Especialista no disponible'}</small></span>
            <Status status={item.estado} />
          </button>) : <p className="agenda-muted">Todavía no tienes citas. Elige un momento para comenzar.</p>}
        </div>}
      </section><p className="agenda-calendar-help"><IconCalendarEvent size={18} aria-hidden="true" />Selecciona una fecha para consultar tus citas y actividades.</p></div>
      <DetalleDiaMovil panel={dayPanel} title={longDate(selectedDate)} className="agenda-sidebar" contextClassName="patient-agenda">
      <aside className="agenda-sidebar" aria-label="Agenda de la fecha seleccionada">
        <section className="agenda-card agenda-selected-date" aria-labelledby="agenda-selected-date-title">
          <h2 id="agenda-selected-date-title" className="agenda-date-label day-sheet-inline-title">{longDate(selectedDate)}</h2>
          <p className="agenda-day-summary" role="status">{dayAppointments.length ? `${dayAppointments.length} citas en esta fecha` : 'No tienes citas el día seleccionado.'}</p>
          {dayAppointments.length ? dayAppointments.map(item => <article className="agenda-day-appointment" key={item.id_cita}>
            <div className="agenda-appointment-title"><SpecialtyIcon specialty={category(item, specialists)} /><div><h3>{titleOf(item, specialists)}</h3><p>{specialistOf(item, specialists)?.nombre || 'Especialista no disponible'}</p></div></div>
            <Status status={item.estado} />
            {dayPanel.mobile
              ? <p className="day-sheet-appointment-time agenda-muted">{appointmentTime(item)} – {appointmentEnd(item)} · {item.modalidad === 'virtual' ? 'En línea' : item.modalidad === 'presencial' ? 'Presencial' : 'Modalidad por confirmar'}</p>
              : <AppointmentFacts appointment={item} />}
            <button type="button" className="agenda-primary agenda-full" onClick={() => { dayPanel.hide(); onDialog({ kind: 'details', id: item.id_cita }) }}>Ver detalles</button>
          </article>) : null}
          {selectedAvailable > 0 && <div className="mt-3">
            <p className="text-sm font-semibold text-[#53651C]">
              {selectedAvailable} {selectedAvailable === 1 ? 'horario disponible' : 'horarios disponibles'}
            </p>
            {dayPanel.mobile && selectedDate >= today && !error && <button type="button"
              className="agenda-primary agenda-full mt-3"
              onClick={() => { dayPanel.hide(); onDialog({ kind: 'book' }) }}>
              Agendar cita <IconArrowRight size={17} aria-hidden="true" />
            </button>}
          </div>}
          {dayTasks.length > 0 && <section aria-label="Pendientes del día" className="mt-4 space-y-3">
            <h3 className="ui-heading font-semibold">Pendientes</h3>
            {dayTasks.map(item => <article key={`${item.tipo}-${item.id_cita || item.id}`} className="rounded-xl border border-line p-3">
              <p className="font-semibold">{item.tipo === 'pago' ? 'Comprobante por enviar' : 'Cambio de horario por responder'}</p>
              {item.vence && <p className="agenda-muted mt-1">Límite: {displayDeadline(item.vence)}</p>}
              <button type="button" className="agenda-text-button mt-2" onClick={() => {
                dayPanel.hide()
                if (item.tipo === 'pago') onDialog({ kind: 'details', id: item.id_cita })
                else {
                  if (workflowsRef.current) workflowsRef.current.open = true
                  requestAnimationFrame(() => {
                    const heading = document.getElementById('agenda-workflows-title')
                    heading?.focus({ preventScroll: true })
                    heading?.scrollIntoView({ block: 'start' })
                  })
                }
              }}>{item.tipo === 'pago' ? 'Ver pago' : 'Revisar cambio'}</button>
            </article>)}
          </section>}
          <AgendaActivitySessions sessions={activitySessions.byDate.get(selectedDate) || []} error={activitySessions.error}
            nextSession={[...activitySessions.byDate.values()].flat().find(session => session.fecha > today)} onSelectDate={moved} />
        </section>

      </aside>
      </DetalleDiaMovil>
    </div>
    </>}

    {dialog?.kind === 'book' && <Modal title="Agendar una cita" onClose={close}>
      {!zone || error ? <p className="agenda-form-error" role="alert">{error || 'Configura una zona horaria IANA para agendar.'}</p>
        : specialists.length ? <BookingForm specialists={specialists} initialDate={selectedDate} initialSpecialist={availabilitySpecialist} token={token} zone={zone} onBook={onBook}
          onClose={booked => { moved(appointmentDate(booked)); setNotice(`Tu solicitud quedó pendiente${booked.solicitud_vence ? ` hasta ${displayDeadline(booked.solicitud_vence)}` : ''}. Aún no está confirmada: debe ser aceptada por la especialista según la modalidad de la consulta. Consulta su estado en esta agenda.`); close() }} />
          : <p className="agenda-muted">No hay especialistas activas para reservar o aún no se pudo cargar el catálogo.</p>}
    </Modal>}
    {dialog?.kind === 'details' && selected && <Modal title="Detalles de la cita" onClose={close}>
      <div className="agenda-detail-summary"><div className="agenda-appointment-title"><SpecialtyIcon specialty={category(selected, specialists)} /><div><h3>{titleOf(selected, specialists)}</h3><p>{specialistOf(selected, specialists)?.nombre || 'Especialista no disponible'}</p></div></div><Status status={selected.estado} /></div>
      <AppointmentFacts appointment={selected} />
      <RescheduleRejectionNotice proposal={rejectedChanges.find(item => item.id_cita_original === selected.id_cita)} original={selected} zone={zone} />
      <PaymentPanel key={`${selected.id_cita}:${token}`} appointment={selected} token={token} onRefresh={onRefresh} />
      {selected.estado === 'preparando' && <p className="agenda-muted">Estamos preparando tu conferencia. El horario está reservado; todavía no hay enlace.</p>}
      {selected.modalidad === 'virtual' && selected.estado === 'confirmada' && isUpcoming(selected) && <div className="agenda-detail-actions">
        <button className="agenda-primary agenda-full" disabled={joining} onClick={join}>{joining ? 'Verificando acceso…' : 'Obtener acceso a Meet'}</button>
        {joinUrl && <a className="agenda-primary agenda-full" href={joinUrl} target="_blank" rel="noopener noreferrer">Unirse a la conferencia</a>}
      </div>}
      {selected.estado === 'pendiente' && selected.solicitud_vence && <p className="agenda-muted">Tu solicitud aún no está confirmada. Debe ser aceptada por la especialista según la modalidad de la consulta. Respuesta esperada hasta {displayDeadline(selected.solicitud_vence)}.</p>}
      {selected.estado === 'pendiente_pago' && selected.pago_vence && <p className="agenda-muted">La cita fue aceptada y espera comprobante hasta {displayDeadline(selected.pago_vence)}.</p>}
      {canCancelAppointment(selected) && confirmCancelId !== selected.id_cita && <button type="button" className="agenda-cancel-action" disabled={Boolean(actionBusy)} onClick={() => setConfirmCancelId(selected.id_cita)}>Cancelar cita</button>}
      {confirmCancelId === selected.id_cita && <div className="agenda-inline-form" role="group" aria-label="Confirmar cancelación">
        <p className="agenda-muted">¿Quieres cancelar esta cita? Esta acción libera el horario.</p>
        <div className="agenda-inline-actions"><button type="button" className="agenda-primary" disabled={Boolean(actionBusy)} onClick={cancelSelected}>
          {actionBusy === `cancel-${selected.id_cita}` ? 'Cancelando…' : 'Sí, cancelar cita'}
        </button><button type="button" className="agenda-outline" onClick={() => setConfirmCancelId(null)}>Conservar cita</button></div>
      </div>}
      {canRequestReschedule(selected, 'paciente') && !reagendas.some(item => item.id_cita_original === selected.id_cita && ['pendiente', 'preparando'].includes(item.estado)) && !showReschedule &&
        <button type="button" className="agenda-outline agenda-full" onClick={() => setShowReschedule(true)}>Proponer otro horario</button>}
      {showReschedule && <RescheduleForm appointment={selected} token={token} zone={zone} onSubmit={requestReschedule} onClose={() => setShowReschedule(false)} />}
      {retirement && <div className="agenda-field-hint" role="status">
        <p>{['retirado', 'ausente'].includes(retirement.ultima_salida)
          ? `Google respondió «${retirement.ultima_salida}»; el retiro sigue pendiente de verificación.`
          : 'La cita se canceló; el retiro de Meet sigue pendiente de verificación.'}</p>
        <button type="button" className="agenda-text-button" disabled={Boolean(actionBusy)} onClick={refreshRetirement}>
          {actionBusy === `retiro-${selected.id_cita}` ? 'Consultando…' : 'Actualizar estado del retiro'}
        </button>
      </div>}
      {actionError && <p role="alert" className="agenda-form-error">{actionError}</p>}
      {detailError && <p role="alert" className="agenda-form-error">{detailError}</p>}
      <div className="agenda-detail-footer"><button type="button" className="agenda-text-button" onClick={close}>Cerrar</button></div>
    </Modal>}
    {dialog?.kind === 'preferences' && <Modal title="Preferencias de avisos" onClose={close}>
      <p className="agenda-muted">Recibe confirmaciones, cambios, cancelaciones y un recordatorio durante las 24 horas anteriores a tu cita. Los avisos se revisan cada 30 minutos y pueden tardar en llegar.</p>
      {preferenceError && <p role="alert" className="agenda-form-error">{preferenceError}</p>}
      {reminder === null && !preferenceError && <p role="status">Cargando tus preferencias…</p>}
      <label className="agenda-checkbox"><input type="checkbox" checked={reminder ?? false} disabled={reminder === null || preferenceBusy} onChange={event => setReminder(event.target.checked)} />Recibir avisos de mis citas por correo</label>
      <button className="agenda-primary agenda-full" onClick={guardarAvisos} disabled={reminder === null || preferenceBusy}>{preferenceBusy ? 'Guardando…' : 'Guardar preferencias'}</button>
    </Modal>}
  </div>
}
