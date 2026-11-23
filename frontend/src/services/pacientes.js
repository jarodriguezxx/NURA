import { request } from './api.js'

export function listPatients(token, search = '', order = 'proxima', offset = 0) {
  const query = new URLSearchParams({ q: search, orden: order, offset: String(offset) })
  return request(`/pacientes?${query}`, { token })
}

export function patientRecord(token, id) {
  return request(`/pacientes/${id}`, { token })
}

export function savePatientRecord(token, id, data, version) {
  return request(`/pacientes/${id}/expediente${version ? '/editar' : ''}`, {
    token,
    method: 'POST',
    body: JSON.stringify({ ...data, ...(version ? { version } : {}) })
  })
}

export function patientAppointments(token, id) {
  return request(`/pacientes/${id}/consultas`, { token })
}

export function patientNotes(token, id, offset = 0, visitId, independent = false) {
  const query = new URLSearchParams({ offset: String(offset) })
  if (visitId != null) query.set('id_cita', String(visitId))
  if (independent) query.set('independientes', 'true')
  return request(`/pacientes/${id}/notas?${query}`, { token })
}

export function addPatientNote(token, id, data) {
  return request(`/pacientes/${id}/notas`, { token, method: 'POST', body: JSON.stringify(data) })
}

export function savePatientGeneralDetails(token, id, data) {
  return request(`/pacientes/${id}/datos-generales`, { token, method: 'POST', body: JSON.stringify(data) })
}

export function generatePatientSummary(token, id, period) {
  return request(`/pacientes/${id}/resumen-ia`, {
    token, method: 'POST', body: JSON.stringify(period), timeoutMs: 165000
  })
}

export function deletePatientNote(token, id, noteId) {
  return request(`/pacientes/${id}/notas/${noteId}`, {token, method: 'DELETE'})
}
