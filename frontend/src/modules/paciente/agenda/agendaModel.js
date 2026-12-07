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

// Las rejillas no muestran citas de psicología mientras esa especialidad no esté
// disponible. No se borran filas: solo se omite el marcador al construir el calendario.
export const esPsicologia = value => specialtyType(value) === 'psicologia'

export function citasParaCalendario(citas = [], especialistas = [], rol = '') {
  if (esPsicologia(rol)) return []
  const tipos = new Map((especialistas || []).map(persona => [persona.id_especialista, specialtyType(persona.especialidad)]))
  return (citas || []).filter(cita => !esPsicologia(cita.especialidad || cita.especialidad_especialista)
    && tipos.get(cita.id_especialista) !== 'psicologia')
}

export const appointmentDate = item => item.inicio_local?.slice(0, 10) || item.inicio_utc.slice(0, 10)
export const appointmentTime = item => item.inicio_local?.slice(11, 16) || item.inicio_utc.slice(11, 16)
export const appointmentEnd = item => item.fin_local?.slice(11, 16) || item.fin_utc.slice(11, 16)
export const isUpcoming = item => item.estado !== 'cancelada' && new Date(item.fin_utc) > new Date()
export const sortedAppointments = items => [...items].sort((a, b) => a.inicio_utc.localeCompare(b.inicio_utc))

export function isWorkflowWithinThreeDays(item, now = Date.now()) {
  const appointmentTime = new Date(item?.inicio_utc).getTime()
  return !Number.isFinite(appointmentTime) || appointmentTime >= now - 3 * 24 * 60 * 60 * 1000
}

export function isProfessionalAppointmentVisible(item, now = Date.now()) {
  if (item?.estado === 'cancelada') return false
  if (item?.estado === 'pendiente') {
    return Boolean(item.solicitud_vence)
      && new Date(item.solicitud_vence).getTime() > now
      && new Date(item.inicio_utc).getTime() > now
  }
  if (item?.estado === 'pendiente_pago') {
    return Boolean(item.pago_vence)
      && new Date(item.pago_vence).getTime() > now
      && new Date(item.inicio_utc).getTime() > now
  }
  return true
}

export function isProfessionalRequestVisible(item, now = Date.now()) {
  if (['cancelada', 'rechazada', 'vencida', 'fallida'].includes(item?.estado)) return false
  if (item?.estado !== 'pendiente') return true
  return Boolean(item.solicitud_vence)
    && new Date(item.solicitud_vence).getTime() > now
    && new Date(item.inicio_utc).getTime() > now
}

export const statusLabel = value => ({
  preparando: 'Preparando Meet', confirmada: 'Confirmada', pendiente: 'Pendiente',
  pendiente_pago: 'Pago pendiente',
  cancelada: 'Cancelada', completada: 'Completada', aceptada: 'Aceptada',
  rechazada: 'Rechazada', vencida: 'Vencida', fallida: 'No se pudo preparar',
  descartado: 'Descartado', aplicado: 'Aplicado', revision: 'Requiere revisión',
})[value] || value

export function canCancelAppointment(item, now = Date.now()) {
  if (!['pendiente', 'pendiente_pago', 'confirmada', 'preparando'].includes(item?.estado)) return false
  if (item.estado === 'pendiente' && (!item.solicitud_vence || new Date(item.solicitud_vence).getTime() <= now)) return false
  if (item.estado === 'pendiente_pago' && (!item.pago_vence || new Date(item.pago_vence).getTime() <= now)) return false
  return new Date(item.inicio_utc).getTime() - now >= 2 * 60 * 60 * 1000
}

export function canRequestReschedule(item, role, now = Date.now()) {
  if (item?.estado !== 'confirmada') return false
  const cutoff = role === 'paciente' ? 6 : 3
  return new Date(item.inicio_utc).getTime() - now >= cutoff * 60 * 60 * 1000
}

export function localDateTimeToUtc(date, time) {
  const parsed = new Date(`${date}T${time}:00`)
  if (Number.isNaN(parsed.getTime())) return ''
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const parts = Intl.DateTimeFormat('en-US', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(parsed)
  const value = name => parts.find(part => part.type === name)?.value
  const matches = `${value('year')}-${value('month')}-${value('day')}` === date
    && `${value('hour')}:${value('minute')}` === time
  return matches ? parsed.toISOString() : ''
}

function zoneLabelFromZone(zone) {
  if (!zone) return 'UTC Pacífico (Mazatlán)'
  if (zone === 'America/Mazatlan') return 'UTC Pacífico (Mazatlán)'
  return zone
}

export function displayDeadline(value, zoneLabel = 'UTC Pacífico (Mazatlán)') {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const txt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  return `${txt} · ${zoneLabel}`
}

// Solo el ultimo cambio de cada cita, aunque la lista llegue sin ordenar.
export function latestRejectedReschedules(items) {
  const latest = new Map()
  for (const item of items) {
    const previous = latest.get(item.id_cita_original)
    if (!previous || item.id_reagenda > previous.id_reagenda) latest.set(item.id_cita_original, item)
  }
  return [...latest.values()].filter(item => item.estado === 'rechazada')
}

export function rescheduleRejectionMessage(item, original, zone) {
  if (!item || item.estado !== 'rechazada') return null
  const matching = original?.id_cita === item.id_cita_original ? original : null
  const state = matching?.estado ?? item.estado_cita_original
  const start = matching?.inicio_utc ?? item.inicio_cita_original
  const payment = matching?.estado_pago ?? item.pago_cita_original
  let description = 'La propuesta fue rechazada. Consulta los detalles de tu cita original.'
  if (state === 'confirmada') {
    const date = new Date(start)
    description = 'La cita original sigue confirmada.'
    if (start && !Number.isNaN(date.getTime())) {
      const label = new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'long', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}),
      }).format(date)
      description = `La cita original sigue confirmada para el ${label} (${zoneLabelFromZone(zone)}).`
    }
  } else if (state === 'cancelada' || state === 'completada') {
    description = `La propuesta fue rechazada. La cita original ahora figura como ${statusLabel(state).toLowerCase()}.`
  }
  return {
    title: 'Cambio de horario rechazado', description,
    payment: state === 'confirmada' && payment === 'confirmado' ? 'El pago sigue confirmado en la cita original.' : '',
  }
}
