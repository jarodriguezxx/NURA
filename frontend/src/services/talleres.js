import { request, API_URL } from './api.js'

// Talleres (especialista y paciente). Las rutas viven bajo /api/v1 en FastAPI.

export function fetchWorkshops(token, { q = '', estado = '' } = {}) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (estado) params.set('estado', estado)
  const query = params.toString() ? `?${params}` : ''
  return request('/api/v1/workshops' + query, { token })
}

export function fetchWorkshop(token, id) {
  return request(`/api/v1/workshops/${id}`, { token })
}

export function createWorkshop(token, datos) {
  return request('/api/v1/workshops', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function updateWorkshop(token, id, datos) {
  return request(`/api/v1/workshops/${id}`, { method: 'PATCH', token, body: JSON.stringify(datos) })
}

export function createActivity(token, idTaller, datos) {
  return request(`/api/v1/workshops/${idTaller}/activities`, { method: 'POST', token, body: JSON.stringify(datos) })
}

export function updateActivity(token, idActividad, datos) {
  return request(`/api/v1/activities/${idActividad}`, { method: 'PATCH', token, body: JSON.stringify(datos) })
}

export function deleteActivity(token, idActividad) {
  return request(`/api/v1/activities/${idActividad}`, { method: 'DELETE', token })
}

export function createResourceLink(token, idActividad, datos) {
  return request(`/api/v1/activities/${idActividad}/resources/link`, {
    method: 'POST', token, body: JSON.stringify(datos),
  })
}

export function deleteResource(token, idActividad, idRecurso) {
  return request(`/api/v1/activities/${idActividad}/resources/${idRecurso}`, { method: 'DELETE', token })
}

export function updateResource(token, idActividad, idRecurso, datos) {
  return request(`/api/v1/activities/${idActividad}/resources/${idRecurso}`, {
    method: 'PATCH', token, body: JSON.stringify(datos),
  })
}

export function deleteEvidence(token, idActividad, idEvidencia) {
  return request(`/api/v1/activities/${idActividad}/evidencias/${idEvidencia}`, { method: 'DELETE', token })
}

export function updateEvidence(token, idActividad, idEvidencia, datos) {
  return request(`/api/v1/activities/${idActividad}/evidencias/${idEvidencia}`, {
    method: 'PATCH', token, body: JSON.stringify(datos),
  })
}

// Authenticated proxy paths for inline previews (the bytes are fetched with the JWT).
export function resourceFilePath(idActividad, idRecurso) {
  return `/api/v1/activities/${idActividad}/resources/${idRecurso}/archivo`
}

export function evidenceFilePath(idActividad, idEvidencia) {
  return `/api/v1/activities/${idActividad}/evidencias/${idEvidencia}/archivo`
}

export function enrollPatient(token, idTaller, datos) {
  return request(`/api/v1/workshops/${idTaller}/participants`, { method: 'POST', token, body: JSON.stringify(datos) })
}

export function unrollPatient(token, idTaller, idPaciente) {
  return request(`/api/v1/workshops/${idTaller}/participants/${idPaciente}`, { method: 'DELETE', token })
}

export function fetchPatients(token) {
  return request('/api/v1/patients', { token })
}

export function fetchSubmissions(token, idActividad) {
  return request(`/api/v1/activities/${idActividad}/submissions`, { token })
}

async function readError(response, mensaje) {
  let data
  try { data = await response.json() } catch { data = null }
  const detail = data && data.detail
  if (typeof detail === 'string') throw new Error(detail)
  throw new Error(mensaje)
}

// Multipart: never set Content-Type here, the browser must add the boundary.
export async function submitActivity(token, idActividad, { archivo, comentario }) {
  const formulario = new FormData()
  formulario.append('archivo', archivo)
  if (comentario) formulario.append('comentario', comentario)
  let response
  try {
    response = await fetch(`${API_URL}/api/v1/activities/${idActividad}/submit`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: formulario,
      signal: AbortSignal.timeout(60000),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  if (!response.ok) await readError(response, 'No se pudo enviar la actividad. Revisa el archivo (PNG, JPG o PDF de hasta 10 MB).')
  return response.json()
}

// Support resource (PDF or image): multipart for the specialist, same rules as evidence.
export async function createResource(token, idActividad, archivo) {
  const formulario = new FormData()
  formulario.append('archivo', archivo)
  let response
  try {
    response = await fetch(`${API_URL}/api/v1/activities/${idActividad}/resources`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: formulario,
      signal: AbortSignal.timeout(60000),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  if (!response.ok) await readError(response, 'No se pudo subir el recurso. Revisa el archivo (PNG, JPG o PDF de hasta 10 MB).')
  return response.json()
}
