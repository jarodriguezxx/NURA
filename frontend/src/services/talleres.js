import { uploadLimitMB } from './uploadLimits.js'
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

// What a non-enrolled patient may see before requesting to join (preview fichas only).
export function fetchWorkshopPreview(token, id) {
  return request(`/api/v1/workshops/${id}/preview`, { token })
}

export function createWorkshop(token, datos) {
  return request('/api/v1/workshops', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function updateWorkshop(token, id, datos) {
  return request(`/api/v1/workshops/${id}`, { method: 'PATCH', token, body: JSON.stringify(datos) })
}

export function deleteWorkshop(token, id) {
  return request(`/api/v1/workshops/${id}`, { method: 'DELETE', token })
}

export function createActivity(token, idTaller, datos) {
  return request(`/api/v1/workshops/${idTaller}/activities`, { method: 'POST', token, body: JSON.stringify(datos) })
}

// The specialist drops the fichas into their final order: the full list of ids, in one shot.
export function reorderActivities(token, idTaller, ids) {
  return request(`/api/v1/workshops/${idTaller}/activities/order`, {
    method: 'PUT', token, body: JSON.stringify({ ids }),
  })
}

// New edition: duplicate the course (usually a closed one) into a fresh Borrador.
export function duplicateWorkshop(token, idTaller) {
  return request(`/api/v1/workshops/${idTaller}/edicion`, { method: 'POST', token })
}

// Audit dossier: regenerate the course PDF inside its own Drive folder; the same
// file is rewritten, so its link never changes.
export function exportDossier(token, idTaller) {
  return request(`/api/v1/workshops/${idTaller}/dossier`, { method: 'POST', token })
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

// The patient asks to enter a published course; the specialist accepts or rejects it.
export function requestJoin(token, idTaller) {
  return request(`/api/v1/workshops/${idTaller}/requests`, { method: 'POST', token })
}

export function decideRequest(token, idTaller, idPaciente, accion) {
  return request(`/api/v1/workshops/${idTaller}/requests/${idPaciente}`, {
    method: 'PATCH', token, body: JSON.stringify({ accion }),
  })
}

export function unrollPatient(token, idTaller, idPaciente) {
  return request(`/api/v1/workshops/${idTaller}/participants/${idPaciente}`, { method: 'DELETE', token })
}

export function fetchSubmissions(token, idActividad) {
  return request(`/api/v1/activities/${idActividad}/submissions`, { token })
}

// Mini chat: one flat thread per Chat ficha (accepted participants write, the specialist moderates).
export function fetchComments(token, idActividad) {
  return request(`/api/v1/activities/${idActividad}/comments`, { token })
}

export function createComment(token, idActividad, texto) {
  return request(`/api/v1/activities/${idActividad}/comments`, {
    method: 'POST', token, body: JSON.stringify({ texto }),
  })
}

export function updateComment(token, idActividad, idComentario, texto) {
  return request(`/api/v1/activities/${idActividad}/comments/${idComentario}`, {
    method: 'PATCH', token, body: JSON.stringify({ texto }),
  })
}

export function deleteComment(token, idActividad, idComentario) {
  return request(`/api/v1/activities/${idActividad}/comments/${idComentario}`, { method: 'DELETE', token })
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
  if (!response.ok) await readError(response, `No se pudo enviar la actividad. Revisa el archivo (PNG, JPG o PDF de hasta ${uploadLimitMB()} MB).`)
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
  if (!response.ok) await readError(response, `No se pudo subir el recurso. Revisa el archivo (PNG, JPG o PDF de hasta ${uploadLimitMB()} MB).`)
  return response.json()
}
