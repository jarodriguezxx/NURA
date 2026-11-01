import { useEffect, useRef, useState } from 'react'
import {
  IconArrowRight, IconBell, IconBrain, IconCalendarEvent, IconChevronLeft,
  IconChevronRight, IconClock, IconLeaf, IconVideo, IconMapPin, IconX,
} from '@tabler/icons-react'
import {
  SPECIALISTS, availableTimes, calendarDays, dateKey, endTime,
  isFutureAppointment, parseDate, sortedAppointments, bookingDateError, validateBooking,
} from './agendaModel.js'
import './agenda.css'
import TimePicker from './TimePicker.jsx'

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

function BookingForm({ appointment, appointments, initialDate, onSave }) {
  const [form, setForm] = useState(() => ({
    specialist: appointment?.specialist || 'nutricion', date: appointment?.date || initialDate || '',
    time: appointment?.time || '', modality: appointment?.modality || 'En línea',
  }))
  const [errors, setErrors] = useState({})
  const dateError = bookingDateError(form.date)
  const shownDateError = errors.date || (form.date ? dateError : '')
  const times = availableTimes(form.date, appointments, appointment?.id)
  function update(key, value) {
    setForm(previous => ({ ...previous, [key]: value, ...(['date', 'specialist'].includes(key) ? { time: '' } : {}) }))
    setErrors({})
  }
  function submit(event) {
    event.preventDefault()
    const nextErrors = validateBooking(form, appointments, appointment?.id)
    setErrors(nextErrors)
    const first = ['specialist', 'date', 'time', 'modality'].find(key => nextErrors[key])
    if (first) {
      requestAnimationFrame(() => document.getElementById(first === 'time' ? 'agenda-times' : `agenda-${first}`)?.focus())
      return
    }
    onSave({ ...form, status: 'Pendiente', id: appointment?.id || crypto.randomUUID() })
  }
  return <form className="agenda-form" onSubmit={submit} noValidate>
    <p className="agenda-muted">{appointment ? 'Puedes cambiar la fecha y elegir un nuevo horario.' : 'Tomamos la fecha seleccionada en el calendario. Puedes cambiarla aquí.'}</p>
    <label htmlFor="agenda-specialist">Especialista</label>
    <select id="agenda-specialist" value={form.specialist} onChange={event => update('specialist', event.target.value)} disabled={Boolean(appointment)} aria-invalid={Boolean(errors.specialist)} aria-describedby={errors.specialist ? 'agenda-specialist-error' : undefined}>
      {SPECIALISTS.map(person => <option key={person.id} value={person.id}>{person.name} · {person.specialty}</option>)}
    </select>
    {errors.specialist && <p id="agenda-specialist-error" className="agenda-field-error" role="alert">{errors.specialist}</p>}
    <label htmlFor="agenda-date">Fecha</label>
    <input id="agenda-date" type="date" required min={dateKey(new Date())} value={form.date}
      onChange={event => update('date', event.target.value)} aria-invalid={Boolean(shownDateError)} aria-describedby={shownDateError ? 'agenda-date-hint agenda-date-error' : 'agenda-date-hint'} />

    <p id="agenda-date-hint" className="agenda-field-hint">Puedes cambiar la fecha. Los horarios disponibles son de lunes a viernes.</p>
    {shownDateError && <p id="agenda-date-error" className="agenda-field-error" role="alert">{shownDateError}</p>}
    <fieldset id="agenda-times" tabIndex={-1} aria-describedby={errors.time ? 'agenda-time-error' : undefined}>
      <legend>Horarios disponibles</legend>
      {times.length > 0 && <TimePicker key={`${form.date}-${form.specialist}`} value={form.time} onChange={time => update('time', time)} times={times} error={errors.time} />}
      {!times.length && !shownDateError && <p className="agenda-muted" role="status">{form.date ? 'No hay horarios disponibles para esta fecha. Prueba otro día.' : 'Selecciona una fecha para ver los horarios.'}</p>}
      {errors.time && <p id="agenda-time-error" className="agenda-field-error" role="alert">{errors.time}</p>}
    </fieldset>
    <label htmlFor="agenda-modality">Modalidad</label>
    <select id="agenda-modality" value={form.modality} onChange={event => update('modality', event.target.value)} aria-invalid={Boolean(errors.modality)} aria-describedby={errors.modality ? 'agenda-modality-error' : undefined}>
      <option>En línea</option><option>Presencial</option>
    </select>
    {errors.modality && <p id="agenda-modality-error" className="agenda-field-error" role="alert">{errors.modality}</p>}

    <button className="agenda-primary agenda-full" type="submit">{appointment ? 'Guardar nuevo horario' : 'Solicitar cita'}</button>
  </form>
}

export default function PatientAgenda({ appointments, onChange, dialog, onDialog }) {
  const today = new Date()
  const initialDate = sortedAppointments(appointments).find(item => item.status !== 'Cancelada' && isFutureAppointment(item))?.date || dateKey(today)
  const [month, setMonth] = useState(() => { const date = parseDate(initialDate); return new Date(date.getFullYear(), date.getMonth(), 1) })
  const [view, setView] = useState('Calendario')
  const [selectedDate, setSelectedDate] = useState(initialDate)
  const [notice, setNotice] = useState('')
  const [reminder, setReminder] = useState(true)
  const days = calendarDays(month.getFullYear(), month.getMonth())
  const ordered = sortedAppointments(appointments)
  const upcoming = ordered.filter(appointment => appointment.status !== 'Cancelada' && isFutureAppointment(appointment))
  const dayAppointments = ordered.filter(item => item.date === selectedDate && item.status !== 'Cancelada')
  const next = upcoming.find(item => item.date !== selectedDate)
  const current = appointments.find(appointment => appointment.id === dialog?.id)
  const close = () => onDialog(null)
  function moveMonth(offset) {
    setMonth(previous => new Date(previous.getFullYear(), previous.getMonth() + offset, 1))
  }
  function save(appointment) {
    const exists = appointments.some(item => item.id === appointment.id)
    onChange(exists ? appointments.map(item => item.id === appointment.id ? appointment : item) : [...appointments, appointment])
    setSelectedDate(appointment.date)
    const date = parseDate(appointment.date)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    setNotice(exists ? 'El nuevo horario se actualizó en tu agenda.' : 'Tu solicitud se agregó a tu agenda.')
    close()
  }
  function cancelAppointment() {
    onChange(appointments.map(appointment => appointment.id === current.id ? { ...appointment, status: 'Cancelada' } : appointment))
    setNotice('La cita se canceló en tu agenda.')
    close()
  }

  return <div className="patient-agenda">
    {notice && <p className="agenda-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><IconX size={18} /></button></p>}
    <div className="agenda-columns">
      <div className="agenda-calendar-column"><section className="agenda-card agenda-calendar" aria-label="Calendario de citas">
        <div className="agenda-tabs" aria-label="Vista de la agenda">
          {['Calendario', 'Lista'].map(name => <button key={name} aria-pressed={view === name} className={view === name ? 'active' : ''} onClick={() => setView(name)}>{name}</button>)}
        </div>
        {view === 'Calendario' ? <>
          <div className="agenda-month-heading">
            <button className="agenda-icon-button" aria-label="Mes anterior" onClick={() => moveMonth(-1)}><IconChevronLeft size={20} /></button>
            <h2 aria-live="polite">{new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(month)} {month.getFullYear()}</h2>
            <button className="agenda-icon-button" aria-label="Mes siguiente" onClick={() => moveMonth(1)}><IconChevronRight size={20} /></button>
            <button className="agenda-today" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDate(dateKey(today)) }}>Hoy</button>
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
                onClick={() => { setSelectedDate(key); if (date.getMonth() !== month.getMonth()) setMonth(new Date(date.getFullYear(), date.getMonth(), 1)) }}>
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
      <p className="agenda-calendar-help"><IconCalendarEvent size={18} aria-hidden="true" />Selecciona una fecha para consultar tus citas.</p>
      </div>

      <aside className="agenda-sidebar" aria-label="Citas de la fecha seleccionada">
        <section className="agenda-card agenda-selected-date" aria-labelledby="agenda-selected-date-title">
          <h2 id="agenda-selected-date-title" className="agenda-date-label">{longDate(selectedDate)}</h2>
          <p className="agenda-day-summary" role="status">{dayAppointments.length ? `${dayAppointments.length} ${dayAppointments.length === 1 ? 'cita en esta fecha' : 'citas en esta fecha'}` : 'No tienes citas en esta fecha'}</p>
          {dayAppointments.length ? dayAppointments.map(appointment => <article className="agenda-day-appointment" key={appointment.id}>
            <div className="agenda-appointment-title"><SpecialtyIcon specialty={appointment.specialist} /><div><h3>{specialistOf(appointment).title}</h3><p>{specialistOf(appointment).name}</p></div></div>
            <Status status={appointment.status} />
            <AppointmentFacts appointment={appointment} />
            <button type="button" className="agenda-primary agenda-full" onClick={() => onDialog({ kind: 'details', id: appointment.id })}>Ver detalles<span className="sr-only"> de {specialistOf(appointment).title} a las {appointment.time}</span></button>
          </article>) : <div className="agenda-date-empty">
            <IconCalendarEvent size={36} stroke={1.3} aria-hidden="true" />
            <p>Un día libre en tu agenda.</p><span>Si quieres reservar un encuentro, utiliza el botón «Agendar cita» de la parte superior.</span>
          </div>}
        </section>
        {next && <section className="agenda-card agenda-later">
          <span className="agenda-pill">Próxima cita en otra fecha</span>
          <div className="agenda-appointment-title"><SpecialtyIcon specialty={next.specialist} /><div><h3>{specialistOf(next).title}</h3><p>{specialistOf(next).name}</p></div></div>
          <div className="agenda-later-footer"><span><IconCalendarEvent size={17} aria-hidden="true" />{shortDate(next.date)} · {next.time}</span><Status status={next.status} /></div>
          <button type="button" className="agenda-text-button" onClick={() => { setSelectedDate(next.date); const date = parseDate(next.date); setMonth(new Date(date.getFullYear(), date.getMonth(), 1)) }}>Ver esta fecha <IconArrowRight size={16} aria-hidden="true" /></button>
        </section>}
      </aside>
    </div>

    <div className="agenda-reminders"><span><IconBell size={22} stroke={1.5} aria-hidden="true" />Tus recordatorios, a tu ritmo.</span><button onClick={() => onDialog({ kind: 'preferences' })}>Preferencias de avisos <IconArrowRight size={17} aria-hidden="true" /></button></div>


    {dialog?.kind === 'book' && <Modal title="Agendar una cita" onClose={close}><BookingForm initialDate={selectedDate} appointments={appointments} onSave={save} /></Modal>}
    {dialog?.kind === 'reschedule' && current && <Modal title="Encuentra un nuevo momento" onClose={close}><BookingForm appointment={current} appointments={appointments} onSave={save} /></Modal>}
    {dialog?.kind === 'details' && current && <Modal title="Detalles de la cita" onClose={close}>
      <div className="agenda-detail-summary">
        <div className="agenda-appointment-title"><SpecialtyIcon specialty={current.specialist} /><div><h3>{specialistOf(current).title}</h3><p>{specialistOf(current).name}</p></div></div>
        <Status status={current.status} />
      </div>
      <AppointmentFacts appointment={current} />
      <p className="agenda-detail-description">Un espacio para acompañar tu bienestar.</p>

      {current.status !== 'Cancelada' && isFutureAppointment(current) && <div className="agenda-detail-actions">
        <button type="button" className="agenda-outline agenda-full" onClick={() => onDialog({ kind: 'reschedule', id: current.id })}>Reprogramar cita</button>
        <button type="button" className="agenda-cancel-action" onClick={() => onDialog({ kind: 'cancel', id: current.id })}>Cancelar cita</button>
      </div>}
      <div className="agenda-detail-footer"><button type="button" className="agenda-text-button" onClick={close}>Cerrar</button></div>
    </Modal>}
    {dialog?.kind === 'cancel' && current && <Modal title="¿Cancelar esta cita?" onClose={close}>
      <p className="agenda-muted">{specialistOf(current).title} con {specialistOf(current).name}.</p><AppointmentFacts appointment={current} />
      <p className="agenda-muted">Puedes volver a agendar cuando encuentres un mejor momento.</p>
      <div className="agenda-modal-actions"><button className="agenda-primary" onClick={close}>Conservar cita</button><button className="agenda-text-button" onClick={cancelAppointment}>Sí, cancelar cita</button></div>
    </Modal>}
    {dialog?.kind === 'preferences' && <Modal title="Preferencias de avisos" onClose={close}>
      <p className="agenda-muted">Elige cómo te gustaría acompañar tus próximas citas.</p>
      <label className="agenda-checkbox"><input type="checkbox" checked={reminder} onChange={event => setReminder(event.target.checked)} />Recordarme mis próximas citas</label>

      <button className="agenda-primary agenda-full" onClick={() => { setNotice('Preferencia actualizada en esta vista.'); close() }}>Listo</button>
    </Modal>}
  </div>
}
