export const SPECIALISTS = [
  { id: 'nutricion', name: 'Dra. Andrea Ruiz', specialty: 'Nutrición', title: 'Consulta de nutrición' },
  { id: 'psicologia', name: 'Lic. Valeria Ortiz', specialty: 'Psicología', title: 'Consulta de psicología' },
]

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

export function availableTimes(date, appointments, excludedId, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
  const day = parseDate(date)
  if (dateKey(day) !== date || [0, 6].includes(day.getDay()) || date < dateKey(now)) return []
  // Demo slots only. A real reservation must check availability atomically on the server.
  return ['09:00', '10:00', '11:00', '16:00', '17:00'].filter(time =>
    new Date(`${date}T${time}:00`) > now &&
    !appointments.some(appointment => appointment.id !== excludedId && appointment.status !== 'Cancelada' && appointment.date === date && appointment.time === time),
  )
}

export function endTime(time) {
  const [hours, minutes] = time.split(':').map(Number)
  const end = hours * 60 + minutes + 50
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
}
