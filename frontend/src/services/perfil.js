import { uploadLimitMB } from './uploadLimits.js'
import { request, API_URL } from './api.js'

export function updateProfile(token, datos) {
  return request('/perfil/actualizar', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function changePassword(token, datos) {
  return request('/perfil/contrasena', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function removeAvatar(token) {
  return request('/perfil/avatar/eliminar', { method: 'POST', token })
}

async function readError(response) {
  let data
  try { data = await response.json() } catch { data = null }
  const detail = data && data.detail
  if (typeof detail === 'string') throw new Error(detail)
  throw new Error(`No se pudo subir la imagen. Comprueba que sea PNG, JPG o WebP de hasta ${uploadLimitMB(6)} MB.`)
}

export async function uploadAvatar(token, archivo) {
  const formulario = new FormData()
  formulario.append('avatar', archivo)
  let response
  try {
    response = await fetch(API_URL + '/perfil/avatar', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: formulario,
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  if (!response.ok) await readError(response)
  return response.json()
}

export async function fetchAvatarUrl(token) {
  let response
  try {
    response = await fetch(API_URL + '/perfil/avatar', {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return null
  }
  if (!response.ok) return null
  const blob = await response.blob()
  return URL.createObjectURL(blob)
}

export async function deleteAccountWithPassword(token, contrasena) {
  return request('/perfil/eliminar', { method: 'POST', token, body: JSON.stringify({ contrasena }) })
}

export function updateSpecialistProfile(token, datos) {
  return request('/perfil/especialista', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function fetchSpecialistTransferDetails(token) {
  return request('/perfil/transferencia', { token })
}

export function updateSpecialistTransferDetails(token, datos) {
  const payload = {
    banco: datos.banco || '',
    titular: datos.titular || '',
    clabe: datos.clabe || '',
  }
  return request('/perfil/transferencia', { method: 'PUT', token, body: JSON.stringify(payload) })
}

export function fetchAdminSpecialists(token) {
  return request('/admin/especialistas', { token })
}

export function createAdminSpecialist(token, datos) {
  return request('/admin/especialistas', { method: 'POST', token, body: JSON.stringify(datos) })
}

export function updateAdminSpecialist(token, idUsuario, datos) {
  return request('/admin/especialistas/' + idUsuario, { method: 'PATCH', token, body: JSON.stringify(datos) })
}

export function resetAdminSpecialistPassword(token, idUsuario, contrasena) {
  return request('/admin/especialistas/' + idUsuario + '/contrasena', { method: 'POST', token, body: JSON.stringify({ contrasena }) })
}

export function unlinkAdminSpecialistGoogle(token, idUsuario) {
  return request('/admin/especialistas/' + idUsuario + '/google/unlink', { method: 'POST', token })
}

export function setAdminSpecialistEstado(token, idUsuario, estado) {
  return request('/admin/especialistas/' + idUsuario + '/estado', { method: 'PATCH', token, body: JSON.stringify({ estado }) })
}

export function fetchAdminProfile(token) {
  return request('/admin/perfil', { token })
}
