import { uploadLimitMB, uploadLimitBytes } from './uploadLimits.js'
import { recoverSession } from './sessionRenewal.js'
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

async function agendaRequest(path, token, options = {}, refreshOnUnauthorized = true) {
  let response
  try {
    response = await fetch(AGENDA_URL + path, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    const suffix = options.method === 'POST'
      ? ` ${options.uncertainHint || 'Actualiza el estado antes de volver a intentar esta acción.'}` : ''
    throw new AgendaError(`No se pudo contactar la agenda. Verifica que el servicio de agenda esté encendido.${suffix}`)
  }
  if (response.status === 401 && refreshOnUnauthorized) {
    const session = await recoverSession(token)
    return agendaRequest(path, session.access_token, options, false)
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

async function agendaMultipart(path, token, body, refreshOnUnauthorized = true) {
  let response
  try {
    response = await fetch(AGENDA_URL + path, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body,
      // Image uploads can take longer than normal agenda requests, especially
      // on mobile networks; allow time for the configured 10 MB receipt limit.
      signal: AbortSignal.timeout(90000),
    })
  } catch {
    throw new AgendaError('No se pudo enviar el comprobante. Consulta el estado del pago antes de volver a intentarlo.')
  }
  if (response.status === 401 && refreshOnUnauthorized) {
    // The file picker can race the app's background session renewal. Refresh
    // once and retry only an unauthorized request, before the upload is stored.
    const session = await recoverSession(token)
    return agendaMultipart(path, session.access_token, body, false)
  }
  let data
  try { data = await response.json() } catch { throw new AgendaError('La agenda devolvió una respuesta inesperada.', response.status) }
  if (!response.ok) throw new AgendaError(data?.detail || 'No se pudo enviar el comprobante.', response.status)
  return data
}

export async function paymentReceiptUrl(token, appointmentId, version, refreshOnUnauthorized = true) {
  let response
  try {
    response = await fetch(`${AGENDA_URL}/api/agenda/citas/${appointmentId}/pago/comprobante/${version}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000),
    })
  } catch { throw new AgendaError('No se pudo cargar el comprobante. Verifica que el servicio de agenda esté encendido.') }
  if (response.status === 401 && refreshOnUnauthorized) {
    const session = await recoverSession(token)
    return paymentReceiptUrl(session.access_token, appointmentId, version, false)
  }
  if (!response.ok) {
    let detail
    try { detail = (await response.json())?.detail } catch { /* unexpected error body */ }
    throw new AgendaError(detail || 'No se pudo cargar el comprobante.', response.status)
  }
  return URL.createObjectURL(await response.blob())
}

const query = values => new URLSearchParams(values).toString()

export const listSpecialists = token => agendaRequest('/api/agenda/especialistas', token)
export const listAppointments = (token, zone) => agendaRequest(`/api/agenda/citas?${query({ zona_horaria: zone, limite: 100 })}`, token)
export const appointmentDetail = (token, id, zone) => agendaRequest(`/api/agenda/citas/${id}?${query({ zona_horaria: zone })}`, token)
export const listSlots = (token, specialist, date, zone, end = date) => agendaRequest(`/api/agenda/horarios?${query({ id_especialista: specialist, fecha_inicio: date, fecha_fin: end, zona_horaria: zone })}`, token)
export const bookAppointment = (token, values) => agendaRequest('/api/agenda/citas', token, {
  method: 'POST', body: JSON.stringify(values), uncertainHint: 'Consulta tus citas antes de volver a enviar una reserva.',
})
export const virtualAccess = (token, zone) => agendaRequest(`/api/agenda/acceso-virtual?${query({ zona_horaria: zone })}`, token)
export const conference = (token, id) => agendaRequest(`/api/agenda/citas/${id}/conferencia`, token)
export const listAvailability = (token, start, end) => agendaRequest(`/api/agenda/franjas?${query({ fecha_inicio: start, fecha_fin: end })}`, token)
export const listOwnSlots = (token, start, end, zone) => agendaRequest(
  `/api/agenda/horarios/propios?${query({ fecha_inicio: start, fecha_fin: end, zona_horaria: zone })}`, token,
)
export const createAvailability = (token, values) => agendaRequest('/api/agenda/franjas', token, { method: 'POST', body: JSON.stringify(values) })
export const configureAvailability = (token, id, values) => agendaRequest(`/api/agenda/franjas/${id}`, token, { method: 'PUT', body: JSON.stringify(values) })
export const deleteAvailability = (token, id) => agendaRequest(`/api/agenda/franjas/${id}`, token, { method: 'DELETE' })
export const getOffice = token => agendaRequest('/api/agenda/consultorio', token)
export const saveOffice = (token, values) => agendaRequest('/api/agenda/consultorio', token, { method: 'PUT', body: JSON.stringify(values) })
export const getAppointmentTariff = token => agendaRequest('/api/agenda/tarifa', token)
export const saveAppointmentTariff = (token, precio_centavos) => agendaRequest('/api/agenda/tarifa', token, {
  method: 'PUT', body: JSON.stringify({ precio_centavos }),
})
export const listAppointmentPayments = token => agendaRequest('/api/agenda/pagos', token)
export const getAppointmentPayment = (token, id) => agendaRequest(`/api/agenda/citas/${id}/pago`, token)
export const uploadAppointmentReceipt = (token, id, file) => {
  if (file.size > uploadLimitBytes()) return Promise.reject(new Error(`El comprobante supera ${uploadLimitMB()} MB.`))
  const form = new FormData()
  form.append('archivo', file)
  return agendaMultipart(`/api/agenda/citas/${id}/pago/comprobante`, token, form)
}
export const decideAppointmentPayment = (token, id, values) => agendaRequest(`/api/agenda/citas/${id}/pago`, token, {
  method: 'PATCH', body: JSON.stringify(values),
})

export const acceptAppointment = (token, id, modalidad) => agendaRequest(`/api/agenda/citas/${id}/aceptar`, token, { method: 'POST', ...(modalidad ? { body: JSON.stringify({ modalidad }) } : {}) })
export const cancelAppointment = (token, id) => agendaRequest(`/api/agenda/citas/${id}/cancelar`, token, { method: 'POST' })
export const getMeetRetirement = (token, id) => agendaRequest(`/api/agenda/citas/${id}/retiro-meet`, token)
export const listCounterproposals = token => agendaRequest('/api/agenda/contrapropuestas', token)
export const decideCounterproposal = (token, id, decision) => agendaRequest(`/api/agenda/contrapropuestas/${id}/${decision}`, token, { method: 'POST' })
export const getCounterproposalSlots = (token, id, start, end, zone) => agendaRequest(
  `/api/agenda/citas/${id}/horarios-propuesta?${query({ fecha_inicio: start, fecha_fin: end, zona_horaria: zone })}`, token,
)
export const rejectWithCounterproposal = (token, id, values) => agendaRequest(`/api/agenda/citas/${id}/rechazar`, token, { method: 'POST', body: JSON.stringify(values) })

export const listReagendas = token => agendaRequest('/api/agenda/reagendas', token)
export const getReagendaSlots = (token, id, start, end, zone) => agendaRequest(
  `/api/agenda/citas/${id}/horarios-reagenda?${query({ fecha_inicio: start, fecha_fin: end, zona_horaria: zone })}`, token,
)
export const createReagenda = (token, id, values) => agendaRequest(`/api/agenda/citas/${id}/reagendas`, token, { method: 'POST', body: JSON.stringify(values) })
export const decideReagenda = (token, id, decision) => agendaRequest(`/api/agenda/reagendas/${id}/${decision}`, token, { method: 'POST' })

export const createFranjaChange = (token, id, values) => agendaRequest(`/api/agenda/franjas/${id}/cambios`, token, { method: 'POST', body: JSON.stringify(values) })
export const getFranjaChange = (token, id) => agendaRequest(`/api/agenda/cambios-franja/${id}`, token)
export const listFranjaChanges = (token, id) => agendaRequest(`/api/agenda/franjas/${id}/cambios`, token)
export const createChangeReagenda = (token, id, values) => agendaRequest(`/api/agenda/cambios-franja/${id}/reagendas`, token, { method: 'POST', body: JSON.stringify(values) })
export const discardFranjaChange = (token, id) => agendaRequest(`/api/agenda/cambios-franja/${id}/descartar`, token, { method: 'POST' })

export const getAppointmentNotices = token => agendaRequest('/api/agenda/avisos', token)
export const saveAppointmentNotices = (token, correo, zona_horaria) => agendaRequest('/api/agenda/avisos', token, {
  method: 'PUT', body: JSON.stringify({ correo, zona_horaria }),
})
