const AGENDA_URL = (import.meta.env?.VITE_AGENDA_URL || 'http://localhost:8001').replace(/\/$/, '')

export class AgendaError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'AgendaError'
    this.status = status
  }
}

export function agendaZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
}

async function agendaRequest(path, token, options = {}) {
  let response
  try {
    response = await fetch(AGENDA_URL + path, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    const suffix = options.method === 'POST' ? ' Consulta tus citas antes de volver a enviar una reserva.' : ''
    throw new AgendaError(`No se pudo contactar la agenda. Verifica que el servicio de agenda esté encendido.${suffix}`)
  }
  let data
  try { data = await response.json() } catch { throw new AgendaError('La agenda devolvió una respuesta inesperada.', response.status) }
  if (!response.ok) {
    const detail = data?.detail
    const message = Array.isArray(detail) ? detail.map(item => item.msg).join('; ') : detail
    throw new AgendaError(message || 'No se pudo completar la solicitud de agenda.', response.status)
  }
  return data
}

const query = values => new URLSearchParams(values).toString()

export const listSpecialists = token => agendaRequest('/api/agenda/especialistas', token)
export const listAppointments = (token, zone) => agendaRequest(`/api/agenda/citas?${query({ zona_horaria: zone, limite: 100 })}`, token)
export const appointmentDetail = (token, id, zone) => agendaRequest(`/api/agenda/citas/${id}?${query({ zona_horaria: zone })}`, token)
export const listSlots = (token, specialist, date, zone) => agendaRequest(`/api/agenda/horarios?${query({ id_especialista: specialist, fecha_inicio: date, fecha_fin: date, zona_horaria: zone })}`, token)
export const bookAppointment = (token, values) => agendaRequest('/api/agenda/citas', token, { method: 'POST', body: JSON.stringify(values) })
export const virtualAccess = (token, zone) => agendaRequest(`/api/agenda/acceso-virtual?${query({ zona_horaria: zone })}`, token)
export const conference = (token, id) => agendaRequest(`/api/agenda/citas/${id}/conferencia`, token)
export const listAvailability = (token, start, end) => agendaRequest(`/api/agenda/franjas?${query({ fecha_inicio: start, fecha_fin: end })}`, token)
export const createAvailability = (token, values) => agendaRequest('/api/agenda/franjas', token, { method: 'POST', body: JSON.stringify(values) })
export const configureAvailability = (token, id, values) => agendaRequest(`/api/agenda/franjas/${id}`, token, { method: 'PUT', body: JSON.stringify(values) })
