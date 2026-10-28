import { useEffect, useRef, useState } from 'react'
import {
  IconArrowRight, IconBell, IconBrain, IconCalendarEvent, IconChevronLeft,
  IconChevronRight, IconClock, IconLeaf, IconPlus, IconVideo, IconMapPin, IconX,
} from '@tabler/icons-react'
import {
  SPECIALISTS, availableTimes, calendarDays, dateKey, endTime,
  isFutureAppointment, parseDate, sortedAppointments,
} from './agendaModel.js'
import './agenda.css'

const longDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(key))
const shortDate = key => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(key))
const specialistOf = appointment => SPECIALISTS.find(person => person.id === appointment.specialist)

function SpecialtyIcon({ specialty }) {
  const Icon = specialty === 'nutricion' ? IconLeaf : IconBrain
  return <span className={`agenda-specialty-icon ${specialty}`}><Icon size={25} stroke={1.5} aria-hidden="true" /></span>
}

function Status({ status }) {
  return <span className={`agenda-status ${status === 'Pendiente' ? 'pending' : status === 'Cancelada' ? 'cancelled' : ''}`}>{status}</span>
}

function AppointmentFacts({ appointment }) {
  const Icon = appointment.modality === 'En línea' ? IconVideo : IconMapPin
  return <dl className="agenda-facts">
    <div><dt><IconCalendarEvent size={21} aria-label="Fecha" /></dt><dd className="agenda-date-label">{longDate(appointment.date)}</dd></div>
    <div><dt><IconClock size={21} aria-label="Horario" /></dt><dd>{appointment.time} – {endTime(appointment.time)}</dd></div>
    <div><dt><Icon size={21} aria-label="Modalidad" /></dt><dd>{appointment.modality}</dd></div>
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
      const controls = [...element.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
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

function BookingForm({ appointment, appointments, onSave }) {
  const [form, setForm] = useState(() => ({
    specialist: appointment?.specialist || 'nutricion', date: appointment?.date || '',
    time: appointment?.time || '', modality: appointment?.modality || 'En línea',
  }))
  const [error, setError] = useState('')
  const times = availableTimes(form.date, appointments, appointment?.id)
  function update(key, value) {
    setForm(previous => ({ ...previous, [key]: value, ...(key === 'date' ? { time: '' } : {}) }))
    setError('')
  }
  function submit(event) {
    event.preventDefault()
    if (!SPECIALISTS.some(person => person.id === form.specialist) ||
      !availableTimes(form.date, appointments, appointment?.id).includes(form.time)) {
      setError('Elige una fecha de lunes a viernes y un horario disponible.')
      return
    }
    onSave({ ...form, status: 'Pendiente', id: appointment?.id || crypto.randomUUID() })
  }
  return <form className="agenda-form" onSubmit={submit}>
    <p className="agenda-muted">Elige a tu especialista y encuentra un momento para ti.</p>
    <label htmlFor="agenda-specialist">Especialista</label>
    <select id="agenda-specialist" value={form.specialist} onChange={event => update('specialist', event.target.value)} disabled={Boolean(appointment)}>
      {SPECIALISTS.map(person => <option key={person.id} value={person.id}>{person.name} · {person.specialty}</option>)}
    </select>
    <label htmlFor="agenda-date">Fecha</label>
    <input id="agenda-date" type="date" required min={dateKey(new Date())} value={form.date}
      onChange={event => update('date', event.target.value)} />
    <fieldset>
      <legend>Horarios de ejemplo</legend>
      <div className="agenda-time-options">
        {times.map(time => <label key={time} className={form.time === time ? 'selected' : ''}>
          <input type="radio" name="agenda-time" value={time} checked={form.time === time} onChange={() => update('time', time)} required />
          {time}
        </label>)}
      </div>
      {!times.length && <p className="agenda-muted" role="status">{form.date ? 'No hay horarios de ejemplo para esta fecha. Prueba otro día de lunes a viernes.' : 'Selecciona una fecha para ver los horarios.'}</p>}
    </fieldset>
    <label htmlFor="agenda-modality">Modalidad</label>
    <select id="agenda-modality" value={form.modality} onChange={event => update('modality', event.target.value)}>
      <option>En línea</option><option>Presencial</option>
    </select>
    {error && <p role="alert" className="agenda-form-error">{error}</p>}
    <p className="agenda-demo-note">Esta es una reserva de ejemplo: no se envía al especialista ni se guarda al cerrar sesión o recargar.</p>
    <button className="agenda-primary agenda-full" type="submit">{appointment ? 'Guardar nuevo horario' : 'Solicitar cita de ejemplo'}</button>
  </form>
}

export default function PatientAgenda({ appointments, onChange, dialog, onDialog }) {
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [view, setView] = useState('Calendario')
  const [selectedDate, setSelectedDate] = useState(dateKey(today))
  const [selectedId, setSelectedId] = useState(null)
  const [notice, setNotice] = useState('')
  const [reminder, setReminder] = useState(true)
  const days = calendarDays(month.getFullYear(), month.getMonth())
  const ordered = sortedAppointments(appointments)
  const upcoming = ordered.filter(appointment => appointment.status !== 'Cancelada' && isFutureAppointment(appointment))
  const selected = upcoming.find(appointment => appointment.id === selectedId)
  const next = selected || upcoming[0]
  const later = next && upcoming.find(appointment => `${appointment.date}T${appointment.time}` > `${next.date}T${next.time}`)
  const current = appointments.find(appointment => appointment.id === dialog?.id)
  const close = () => onDialog(null)
  function moveMonth(offset) {
    setMonth(previous => new Date(previous.getFullYear(), previous.getMonth() + offset, 1))
  }
  function save(appointment) {
    const exists = appointments.some(item => item.id === appointment.id)
    onChange(exists ? appointments.map(item => item.id === appointment.id ? appointment : item) : [...appointments, appointment])
    setSelectedId(appointment.id)
    setSelectedDate(appointment.date)
    const date = parseDate(appointment.date)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    setNotice(exists ? 'El nuevo horario se actualizó en tu agenda de ejemplo.' : 'Tu solicitud se agregó a la agenda de ejemplo.')
    close()
  }
  function cancelAppointment() {
    onChange(appointments.map(appointment => appointment.id === current.id ? { ...appointment, status: 'Cancelada' } : appointment))
    setNotice('La cita se canceló en tu agenda de ejemplo.')
    setSelectedId(null)
    close()
  }

  return <div className="patient-agenda">
    {notice && <p className="agenda-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><IconX size={18} /></button></p>}
    <div className="agenda-columns">
      <section className="agenda-card agenda-calendar" aria-label="Calendario de citas">
        <div className="agenda-tabs" aria-label="Vista de la agenda">
          {['Calendario', 'Lista'].map(name => <button key={name} aria-pressed={view === name} className={view === name ? 'active' : ''} onClick={() => setView(name)}>{name}</button>)}
        </div>
        {view === 'Calendario' ? <>
          <div className="agenda-month-heading">
            <button className="agenda-icon-button" aria-label="Mes anterior" onClick={() => moveMonth(-1)}><IconChevronLeft size={20} /></button>
            <h2 aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(month)} {month.getFullYear()}</h2>
            <button className="agenda-icon-button" aria-label="Mes siguiente" onClick={() => moveMonth(1)}><IconChevronRight size={20} /></button>
            <button className="agenda-today" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDate(dateKey(today)); setSelectedId(null) }}>Hoy</button>
          </div>
          <div className="agenda-weekdays" aria-hidden="true">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="agenda-grid">
            {days.map(date => {
              const key = dateKey(date)
              const events = ordered.filter(appointment => appointment.date === key && appointment.status !== 'Cancelada')
              const isToday = key === dateKey(today)
              return <button key={key} type="button" aria-pressed={selectedDate === key}
                aria-label={`${longDate(key)} de ${date.getFullYear()}${isToday ? ', hoy' : ''}, ${events.length} ${events.length === 1 ? 'cita' : 'citas'}${events.length ? ': ' + events.map(event => `${event.time}, ${specialistOf(event).specialty}`).join('; ') : ''}`}
                className={`agenda-day ${date.getMonth() !== month.getMonth() ? 'other-month' : ''} ${selectedDate === key ? 'selected-day' : ''}`}
                onClick={() => { setSelectedDate(key); setSelectedId(events[0]?.id || null) }}>
                <span className={`agenda-day-number ${isToday ? 'is-today' : ''}`}>{date.getDate()}</span>
                {events.slice(0, 2).map(event => <span className={`agenda-event ${event.specialist}`} key={event.id} title={`${event.time} · ${specialistOf(event).specialty}`}>
                  <span className="agenda-dot" /> <span>{event.time}<span className="agenda-event-specialty"> · {specialistOf(event).specialty}</span></span>
                </span>)}
                {events.length > 2 && <span className="agenda-more">+{events.length - 2} citas</span>}
              </button>
            })}
          </div>
          <div className="agenda-legend"><span><i className="agenda-dot nutricion" /> Nutrición</span><span><i className="agenda-dot psicologia" /> Psicología</span></div>
        </> : <div className="agenda-list">
          <h2>Tus citas</h2>
          {ordered.length ? ordered.map(appointment => <button key={appointment.id} className="agenda-list-item" onClick={() => onDialog({ kind: 'details', id: appointment.id })}>
            <SpecialtyIcon specialty={appointment.specialist} />
            <span className="agenda-list-description"><strong>{specialistOf(appointment).title}</strong><span>{shortDate(appointment.date)} · {appointment.time}</span><small>{specialistOf(appointment).name}</small></span>
            <Status status={appointment.status} />
          </button>) : <p className="agenda-muted">Todavía no tienes citas. Elige un momento para comenzar.</p>}
        </div>}
      </section>

      <aside className="agenda-sidebar" aria-label="Próximas citas">
        {next ? <section className="agenda-card agenda-next">
          <span className="agenda-pill">{selected ? 'Cita seleccionada' : 'Próxima cita'}</span>
          <div className="agenda-appointment-title"><SpecialtyIcon specialty={next.specialist} /><div><h2>{specialistOf(next).title}</h2><p>{specialistOf(next).name}</p></div></div>
          <Status status={next.status} />
          <AppointmentFacts appointment={next} />
          <button className="agenda-primary agenda-full" onClick={() => onDialog({ kind: 'details', id: next.id })}>Ver detalles</button>
          <div className="agenda-secondary-actions">
            <button onClick={() => onDialog({ kind: 'reschedule', id: next.id })}>Reprogramar</button><span aria-hidden="true">|</span>
            <button onClick={() => onDialog({ kind: 'cancel', id: next.id })}>Cancelar cita</button>
          </div>
        </section> : <section className="agenda-card agenda-empty">
          <IconCalendarEvent size={38} stroke={1.3} aria-hidden="true" />
          <h2>Un espacio para ti</h2><p>No tienes citas próximas. Cuando lo necesites, puedes elegir un nuevo encuentro.</p>
          <button className="agenda-primary" onClick={() => onDialog({ kind: 'book' })}><IconPlus size={18} aria-hidden="true" /> Agendar cita</button>
        </section>}
        {later && <section className="agenda-card agenda-later">
          <h2>Después en tu agenda</h2>
          <div className="agenda-appointment-title"><SpecialtyIcon specialty={later.specialist} /><div><h3>{specialistOf(later).title}</h3><p>{specialistOf(later).name}</p></div></div>
          <div className="agenda-later-footer"><span><IconCalendarEvent size={17} aria-hidden="true" />{shortDate(later.date)} · {later.time}</span><Status status={later.status} /></div>
          <button className="agenda-text-button" onClick={() => { setSelectedId(later.id); setSelectedDate(later.date) }}>Ver esta cita <IconArrowRight size={16} aria-hidden="true" /></button>
        </section>}
      </aside>
    </div>

    <div className="agenda-reminders"><span><IconBell size={22} stroke={1.5} aria-hidden="true" />Tus recordatorios, a tu ritmo.</span><button onClick={() => onDialog({ kind: 'preferences' })}>Preferencias de avisos <IconArrowRight size={17} aria-hidden="true" /></button></div>
    <p className="agenda-demo-note">Agenda de ejemplo. Los cambios se mantienen al navegar dentro de tu cuenta, pero no se guardan al cerrar sesión o recargar.</p>

    {dialog?.kind === 'book' && <Modal title="Agendar una cita" onClose={close}><BookingForm appointments={appointments} onSave={save} /></Modal>}
    {dialog?.kind === 'reschedule' && current && <Modal title="Encuentra un nuevo momento" onClose={close}><BookingForm appointment={current} appointments={appointments} onSave={save} /></Modal>}
    {dialog?.kind === 'details' && current && <Modal title={specialistOf(current).title} onClose={close}>
      <p className="agenda-muted">{specialistOf(current).name}</p><Status status={current.status} /><AppointmentFacts appointment={current} />
      <p className="agenda-demo-note">Cita de ejemplo. {current.modality === 'En línea' ? 'El enlace para la consulta se habilitará cuando se conecte la agenda real.' : 'La ubicación se confirmará con tu especialista cuando se conecte la agenda real.'}</p>
      {current.status !== 'Cancelada' && isFutureAppointment(current) && <div className="agenda-modal-actions"><button className="agenda-primary" onClick={() => onDialog({ kind: 'reschedule', id: current.id })}>Reprogramar</button><button className="agenda-text-button" onClick={() => onDialog({ kind: 'cancel', id: current.id })}>Cancelar cita</button></div>}
    </Modal>}
    {dialog?.kind === 'cancel' && current && <Modal title="¿Cancelar esta cita?" onClose={close}>
      <p className="agenda-muted">{specialistOf(current).title} con {specialistOf(current).name}.</p><AppointmentFacts appointment={current} />
      <p className="agenda-muted">Puedes volver a agendar cuando encuentres un mejor momento.</p>
      <div className="agenda-modal-actions"><button className="agenda-primary" onClick={close}>Conservar cita</button><button className="agenda-text-button" onClick={cancelAppointment}>Sí, cancelar cita</button></div>
    </Modal>}
    {dialog?.kind === 'preferences' && <Modal title="Preferencias de avisos" onClose={close}>
      <p className="agenda-muted">Elige cómo te gustaría acompañar tus próximas citas.</p>
      <label className="agenda-checkbox"><input type="checkbox" checked={reminder} onChange={event => setReminder(event.target.checked)} />Recordarme mis próximas citas</label>
      <p className="agenda-demo-note">Preferencia de ejemplo: por ahora no se envían recordatorios.</p>
      <button className="agenda-primary agenda-full" onClick={() => { setNotice('Preferencia actualizada en esta vista de ejemplo.'); close() }}>Listo</button>
    </Modal>}
  </div>
}
