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

export function todayKey(zone) {
  const parts = Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const get = name => parts.find(part => part.type === name).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function bookingDateError(date, today) {
  if (!date) return 'Selecciona una fecha para tu cita.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(parseDate(date)) !== date) return 'Selecciona una fecha válida.'
  if (date < today) return 'No puedes reservar en una fecha pasada.'
  return ''
}

export const specialtyType = value => String(value || '').toLowerCase().includes('psic') ? 'psicologia' : 'nutricion'
export const specialtyLabel = value => specialtyType(value) === 'psicologia' ? 'Psicología' : 'Nutrición'

export const appointmentDate = item => item.inicio_local?.slice(0, 10) || item.inicio_utc.slice(0, 10)
export const appointmentTime = item => item.inicio_local?.slice(11, 16) || item.inicio_utc.slice(11, 16)
export const appointmentEnd = item => item.fin_local?.slice(11, 16) || item.fin_utc.slice(11, 16)
export const isUpcoming = item => item.estado !== 'cancelada' && new Date(item.fin_utc) > new Date()
export const sortedAppointments = items => [...items].sort((a, b) => a.inicio_utc.localeCompare(b.inicio_utc))
export const statusLabel = value => ({ preparando: 'Preparando Meet', confirmada: 'Confirmada', pendiente: 'Pendiente', cancelada: 'Cancelada', completada: 'Completada' })[value] || value
