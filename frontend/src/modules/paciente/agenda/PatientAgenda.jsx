import { useEffect, useRef, useState } from 'react'
import {
  IconArrowRight, IconBell, IconBrain, IconCalendarEvent, IconChevronLeft,
  IconChevronRight, IconClock, IconLeaf, IconVideo, IconMapPin, IconX,
} from '@tabler/icons-react'
import {
  appointmentDate, appointmentEnd, appointmentTime, bookingDateError, calendarDays,
  dateKey, isUpcoming, parseDate, sortedAppointments, specialtyLabel, specialtyType,
  statusLabel, todayKey,
} from './agendaModel.js'
import { appointmentDetail, conference, listSlots, virtualAccess } from '../../../services/agenda.js'
import TimePicker from './TimePicker.jsx'
import './agenda.css'

const longDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(key))
const shortDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(key))
const specialistOf = (appointment, specialists) => specialists.find(person => person.id_especialista === appointment.id_especialista)
const category = (appointment, specialists) => specialistOf(appointment, specialists) ? specialtyType(specialistOf(appointment, specialists).especialidad) : ''
const titleOf = (appointment, specialists) => specialistOf(appointment, specialists) ? `Consulta de ${specialtyLabel(specialistOf(appointment, specialists).especialidad).toLowerCase()}` : 'Consulta'

function SpecialtyIcon({ specialty }) {
  const Icon = specialty === 'nutricion' ? IconLeaf : specialty === 'psicologia' ? IconBrain : IconCalendarEvent
  return <span className={`agenda-specialty-icon ${specialty}`}><Icon size={25} stroke={1.5} aria-hidden="true" /></span>
}

function Status({ status }) {
  const text = statusLabel(status)
  return <span className={`agenda-status ${status === 'pendiente' || status === 'preparando' ? 'pending' : status === 'cancelada' ? 'cancelled' : ''}`}>{text}</span>
}

function AppointmentFacts({ appointment }) {
  const Icon = appointment.modalidad === 'virtual' ? IconVideo : IconMapPin
  return <dl className="agenda-facts">
    <div><dt><IconCalendarEvent size={21} aria-label="Fecha" /></dt><dd className="agenda-date-label">{longDate(appointmentDate(appointment))}</dd></div>
    <div><dt><IconClock size={21} aria-label="Horario" /></dt><dd>{appointmentTime(appointment)} – {appointmentEnd(appointment)} · {appointment.zona_horaria}</dd></div>
    <div><dt><Icon size={21} aria-label="Modalidad" /></dt><dd>{appointment.modalidad === 'virtual' ? 'En línea' : 'Presencial'}</dd></div>
    {appointment.modalidad === 'presencial' && <div><dt>Consultorio</dt><dd>{appointment.ubicacion} · {appointment.direccion}</dd></div>}
  </dl>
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

function BookingForm({ specialists, initialDate, token, zone, onBook, onClose }) {
  const [form, setForm] = useState({ specialist: specialists[0]?.id_especialista || '', date: initialDate, start: '', modality: '' })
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
    if (saving || uncertain || !chosen || !chosen.modalidades.includes(form.modality)) return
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
    <p className="agenda-muted">Selecciona una especialista, fecha y bloque disponible. Horario en {zone}.</p>
    <label htmlFor="agenda-specialist">Especialista</label>
    <select id="agenda-specialist" value={form.specialist} onChange={event => update('specialist', Number(event.target.value))} required>
      {specialists.map(person => <option key={person.id_especialista} value={person.id_especialista}>{person.nombre} · {person.especialidad}</option>)}
    </select>
    <label htmlFor="agenda-date">Fecha</label>
    <input id="agenda-date" type="date" required min={today} value={form.date} onChange={event => update('date', event.target.value)} aria-invalid={Boolean(dateError)} />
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
    {chosen && <><label htmlFor="agenda-modality">Modalidad</label>
      <select id="agenda-modality" value={form.modality} required onChange={event => setForm(previous => ({ ...previous, modality: event.target.value }))}>
        <option value="">Selecciona modalidad</option>
        {chosen.modalidades.map(option => <option key={option} value={option}>{option === 'virtual' ? 'En línea' : 'Presencial'}</option>)}
      </select>
      {form.modality === 'presencial' && <p className="agenda-muted">{chosen.ubicacion} · {chosen.direccion}</p>}</>}
    {error && <p className="agenda-form-error" role="alert">{error}</p>}
    {saveError && <p className="agenda-form-error" role="alert">{saveError}</p>}
    {uncertain && <p className="agenda-muted">Comprueba tu lista de citas antes de volver a intentar la reserva.</p>}
    <button className="agenda-primary agenda-full" type="submit" disabled={saving || loading || uncertain || !chosen || !form.modality}>{saving ? 'Reservando…' : 'Reservar cita'}</button>
  </form>
}

export default function PatientAgenda({ appointments, specialists, token, zone, loading, error, onRefresh, onBook, dialog, onDialog }) {
  const today = zone ? todayKey(zone) : dateKey(new Date())
  const [month, setMonth] = useState(() => { const date = parseDate(today); return new Date(date.getFullYear(), date.getMonth(), 1) })
  const [view, setView] = useState('Calendario')
  const [selectedDate, setSelectedDate] = useState(today)
  const [notice, setNotice] = useState('')
  const [reminder, setReminder] = useState(true)
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [joinUrl, setJoinUrl] = useState('')
  const [joining, setJoining] = useState(false)
  const ordered = sortedAppointments(appointments)
  const upcoming = ordered.filter(isUpcoming)
  const dayAppointments = ordered.filter(item => appointmentDate(item) === selectedDate && item.estado !== 'cancelada')
  const next = upcoming.find(item => appointmentDate(item) !== selectedDate)
  const current = appointments.find(item => item.id_cita === dialog?.id)
  const selected = current || (detail?.id_cita === dialog?.id ? detail : null)
  const days = calendarDays(month.getFullYear(), month.getMonth())
  const close = () => onDialog(null)

  useEffect(() => {
    if (!appointments.some(item => item.estado === 'preparando')) return
    const timer = setInterval(onRefresh, 20000)
    return () => clearInterval(timer)
  }, [appointments, onRefresh])

  useEffect(() => {
    if (dialog?.kind !== 'details' || !dialog.id || !zone) return
    let active = true
    appointmentDetail(token, dialog.id, zone).then(data => { if (active) setDetail(data) })
      .catch(failure => { if (active) setDetailError(failure.message) })
    return () => { active = false; setDetail(null); setDetailError(''); setJoinUrl('') }
  }, [dialog, token, zone])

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
    {notice && <p className="agenda-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><IconX size={18} /></button></p>}
    {loading && <p role="status" className="agenda-muted">Cargando tus citas…</p>}
    {error && <p role="alert" className="agenda-form-error">{error} <button className="agenda-text-button" onClick={onRefresh}>Volver a intentar</button></p>}
    {!zone && <p role="alert" className="agenda-form-error">Tu navegador no informó una zona horaria IANA. Configúrala para usar la agenda.</p>}
    {!loading && !error && <><p className="agenda-demo-note">Se muestran hasta 100 citas más recientes; puede haber anteriores. Esto no es un expediente clínico.</p>
    <div className="agenda-columns">
      <div className="agenda-calendar-column"><section className="agenda-card agenda-calendar" aria-label="Calendario de citas">
        <div className="agenda-tabs" aria-label="Vista de la agenda">{['Calendario', 'Lista'].map(name => <button key={name} aria-pressed={view === name} className={view === name ? 'active' : ''} onClick={() => setView(name)}>{name}</button>)}</div>
        {view === 'Calendario' ? <>
          <div className="agenda-month-heading">
            <button className="agenda-icon-button" aria-label="Mes anterior" onClick={() => setMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}><IconChevronLeft size={20} /></button>
            <h2 aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(month)} {month.getFullYear()}</h2>
            <button className="agenda-icon-button" aria-label="Mes siguiente" onClick={() => setMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}><IconChevronRight size={20} /></button>
            <button className="agenda-today" onClick={() => moved(today)}>Hoy</button>
          </div>
          <div className="agenda-weekdays" aria-hidden="true">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="agenda-grid">{days.map(date => {
            const key = dateKey(date)
            const events = ordered.filter(item => appointmentDate(item) === key && item.estado !== 'cancelada')
            return <button key={key} type="button" aria-pressed={selectedDate === key}
              aria-label={`${longDate(key)} de ${date.getFullYear()}, ${events.length} citas`}
              className={`agenda-day ${date.getMonth() !== month.getMonth() ? 'other-month' : ''} ${selectedDate === key ? 'selected-day' : ''}`}
              onClick={() => moved(key)}>
              <span className={`agenda-day-number ${key === today ? 'is-today' : ''}`}>{date.getDate()}</span>
              {events.slice(0, 2).map(item => <span className={`agenda-event ${category(item, specialists)}`} key={item.id_cita} title={titleOf(item, specialists)}>
                <span className="agenda-dot" /><span>{appointmentTime(item)}<span className="agenda-event-specialty"> · {specialistOf(item, specialists)?.nombre || 'Especialista no disponible'}</span></span>
              </span>)}
              {events.length > 2 && <span className="agenda-more">+{events.length - 2} citas</span>}
            </button>
          })}</div>
          <div className="agenda-legend"><span><i className="agenda-dot nutricion" /> Nutrición</span><span><i className="agenda-dot psicologia" /> Psicología</span></div>
        </> : <div className="agenda-list"><h2>Tus citas</h2>
          {ordered.length ? ordered.map(item => <button key={item.id_cita} className="agenda-list-item" onClick={() => onDialog({ kind: 'details', id: item.id_cita })}>
            <SpecialtyIcon specialty={category(item, specialists)} />
            <span className="agenda-list-description"><strong>{titleOf(item, specialists)}</strong><span>{shortDate(appointmentDate(item))} · {appointmentTime(item)}</span><small>{specialistOf(item, specialists)?.nombre || 'Especialista no disponible'}</small></span>
            <Status status={item.estado} />
          </button>) : <p className="agenda-muted">Todavía no tienes citas. Elige un momento para comenzar.</p>}
        </div>}
      </section><p className="agenda-calendar-help"><IconCalendarEvent size={18} aria-hidden="true" />Selecciona una fecha para consultar tus citas.</p></div>
      <aside className="agenda-sidebar" aria-label="Citas de la fecha seleccionada">
        <section className="agenda-card agenda-selected-date" aria-labelledby="agenda-selected-date-title">
          <h2 id="agenda-selected-date-title" className="agenda-date-label">{longDate(selectedDate)}</h2>
          <p className="agenda-day-summary" role="status">{dayAppointments.length ? `${dayAppointments.length} citas en esta fecha` : 'No tienes citas en esta fecha'}</p>
          {dayAppointments.length ? dayAppointments.map(item => <article className="agenda-day-appointment" key={item.id_cita}>
            <div className="agenda-appointment-title"><SpecialtyIcon specialty={category(item, specialists)} /><div><h3>{titleOf(item, specialists)}</h3><p>{specialistOf(item, specialists)?.nombre || 'Especialista no disponible'}</p></div></div>
            <Status status={item.estado} /><AppointmentFacts appointment={item} />
            <button type="button" className="agenda-primary agenda-full" onClick={() => onDialog({ kind: 'details', id: item.id_cita })}>Ver detalles</button>
          </article>) : <div className="agenda-date-empty"><IconCalendarEvent size={36} stroke={1.3} aria-hidden="true" /><p>Un día libre en tu agenda.</p><span>Puedes reservar un encuentro desde «Agendar cita».</span></div>}
        </section>
        {next && <section className="agenda-card agenda-later"><span className="agenda-pill">Próxima cita en otra fecha</span>
          <div className="agenda-appointment-title"><SpecialtyIcon specialty={category(next, specialists)} /><div><h3>{titleOf(next, specialists)}</h3><p>{specialistOf(next, specialists)?.nombre || 'Especialista no disponible'}</p></div></div>
          <div className="agenda-later-footer"><span><IconCalendarEvent size={17} aria-hidden="true" />{shortDate(appointmentDate(next))} · {appointmentTime(next)}</span><Status status={next.estado} /></div>
          <button type="button" className="agenda-text-button" onClick={() => moved(appointmentDate(next))}>Ver esta fecha <IconArrowRight size={16} aria-hidden="true" /></button>
        </section>}
      </aside>
    </div></>}

    <div className="agenda-reminders"><span><IconBell size={22} stroke={1.5} aria-hidden="true" />Avisos: vista de ejemplo, sin envío de recordatorios.</span><button onClick={() => onDialog({ kind: 'preferences' })}>Preferencias de avisos <IconArrowRight size={17} aria-hidden="true" /></button></div>

    {dialog?.kind === 'book' && <Modal title="Agendar una cita" onClose={close}>
      {!zone || error ? <p className="agenda-form-error" role="alert">{error || 'Configura una zona horaria IANA para agendar.'}</p>
        : specialists.length ? <BookingForm specialists={specialists} initialDate={selectedDate} token={token} zone={zone} onBook={onBook}
          onClose={booked => { moved(appointmentDate(booked)); setNotice(booked.estado === 'preparando' ? 'Tu cita prepara una conferencia. Consulta su estado más tarde.' : 'Tu cita presencial quedó confirmada.'); close() }} />
          : <p className="agenda-muted">No hay especialistas activas para reservar o aún no se pudo cargar el catálogo.</p>}
    </Modal>}
    {dialog?.kind === 'details' && selected && <Modal title="Detalles de la cita" onClose={close}>
      <div className="agenda-detail-summary"><div className="agenda-appointment-title"><SpecialtyIcon specialty={category(selected, specialists)} /><div><h3>{titleOf(selected, specialists)}</h3><p>{specialistOf(selected, specialists)?.nombre || 'Especialista no disponible'}</p></div></div><Status status={selected.estado} /></div>
      <AppointmentFacts appointment={selected} />
      {selected.estado === 'preparando' && <p className="agenda-muted">Estamos preparando tu conferencia. El horario está reservado; todavía no hay enlace.</p>}
      {selected.modalidad === 'virtual' && selected.estado === 'confirmada' && isUpcoming(selected) && <div className="agenda-detail-actions">
        <button className="agenda-primary agenda-full" disabled={joining} onClick={join}>{joining ? 'Verificando acceso…' : 'Obtener acceso a Meet'}</button>
        {joinUrl && <a className="agenda-primary agenda-full" href={joinUrl} target="_blank" rel="noopener noreferrer">Unirse a la conferencia</a>}
      </div>}
      {detailError && <p role="alert" className="agenda-form-error">{detailError}</p>}
      <p className="agenda-muted">La cancelación y la reprogramación todavía no están disponibles.</p>
      <div className="agenda-detail-footer"><button type="button" className="agenda-text-button" onClick={close}>Cerrar</button></div>
    </Modal>}
    {dialog?.kind === 'preferences' && <Modal title="Preferencias de avisos" onClose={close}>
      <p className="agenda-muted">Vista de ejemplo: todavía no se envían recordatorios.</p>
      <label className="agenda-checkbox"><input type="checkbox" checked={reminder} onChange={event => setReminder(event.target.checked)} />Recordarme mis próximas citas (solo en esta vista)</label>
      <button className="agenda-primary agenda-full" onClick={close}>Listo</button>
    </Modal>}
  </div>
}
