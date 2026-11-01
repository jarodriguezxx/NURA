export const SPECIALISTS = [
  { id: 'nutricion', name: 'Dra. Andrea Ruiz', specialty: 'Nutrición', title: 'Consulta de nutrición' },
  { id: 'psicologia', name: 'Lic. Valeria Ortiz', specialty: 'Psicología', title: 'Consulta de psicología' },
]

// Local appointment window: starts at any minute, 09:00–19:00.
// These slots remain illustrative until specialist availability is connected.
export const BOOKING_TIMES = Array.from({ length: 601 }, (_, index) => {
  const minutes = 9 * 60 + index
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})

export function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function parseDate(key) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function calendarDays(year, month) {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7
  const count = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7
  return Array.from({ length: count }, (_, index) => new Date(year, month, index - offset + 1))
}

export function createExampleAppointments(today = new Date()) {
  function nextWeekday(weekday) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7 || 7))
    return dateKey(date)
  }
  return [
    { id: 'example-nutrition', specialist: 'nutricion', date: nextWeekday(4), time: '10:00', modality: 'En línea', status: 'Confirmada' },
    { id: 'example-psychology', specialist: 'psicologia', date: nextWeekday(1), time: '16:00', modality: 'En línea', status: 'Pendiente' },
  ]
}

export function isFutureAppointment(appointment, now = new Date()) {
  return new Date(`${appointment.date}T${appointment.time}:00`) > now
}

export function sortedAppointments(appointments) {
  return [...appointments].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
}

export function bookingDateError(date, now = new Date()) {
  if (!date) return 'Selecciona una fecha para tu cita.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(parseDate(date)) !== date) return 'Selecciona una fecha válida.'
  if (date < dateKey(now)) return 'No puedes agendar una cita en una fecha pasada. Elige otra fecha.'
  if ([0, 6].includes(parseDate(date).getDay())) return 'Los horarios disponibles son de lunes a viernes. Elige otro día.'
  return ''
}

export function availableTimes(date, appointments, excludedId, now = new Date()) {
  if (bookingDateError(date, now)) return []
  // Demo slots only. Real availability must be checked atomically on the server.
  return BOOKING_TIMES.filter(time => {
    const start = new Date(`${date}T${time}:00`).getTime()
    const end = start + 50 * 60000
    return start > now.getTime() && !appointments.some(appointment => {
      if (appointment.id === excludedId || appointment.status === 'Cancelada' || appointment.date !== date) return false
      const otherStart = new Date(`${appointment.date}T${appointment.time}:00`).getTime()
      return start < otherStart + 50 * 60000 && end > otherStart
    })
  })
}

export function validateBooking(form, appointments, excludedId, now = new Date()) {
  const errors = {}
  if (!SPECIALISTS.some(person => person.id === form.specialist)) errors.specialist = 'Selecciona un especialista válido.'
  const dateError = bookingDateError(form.date, now)
  if (dateError) errors.date = dateError
  else if (!availableTimes(form.date, appointments, excludedId, now).length) errors.time = 'Ya no hay horarios disponibles en esta fecha. Elige otra fecha.'
  else if (!form.time) errors.time = 'Selecciona un horario disponible.'
  else if (!availableTimes(form.date, appointments, excludedId, now).includes(form.time)) errors.time = 'Ese horario ya pasó o está ocupado. Elige otro horario.'
  if (!['En línea', 'Presencial'].includes(form.modality)) errors.modality = 'Selecciona una modalidad válida.'
  return errors
}

export function endTime(time) {
  const [hours, minutes] = time.split(':').map(Number)
  const end = hours * 60 + minutes + 50
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
}
