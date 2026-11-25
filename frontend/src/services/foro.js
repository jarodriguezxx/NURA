import { request } from './api.js'

const base = '/api/foro/publicaciones'
export function forumChanged() { window.dispatchEvent(new Event('nura:foro-changed')) }
async function changed(promise) { const data = await promise; forumChanged(); return data }
export const listForumPosts = (token, before, tag = '') => {
  const query = new URLSearchParams()
  if (before) query.set('antes', before)
  if (tag) query.set('etiqueta', tag)
  return request(base + (query.size ? '?' + query : ''), { token })
}
export const listForumTags = token => request('/api/foro/etiquetas', { token })
export const saveForumPost = (token, data, id) => changed(request(base + (id ? '/' + id : ''), {
  token, method: id ? 'PATCH' : 'POST', body: JSON.stringify({ ...data, etiqueta: data.etiqueta || null }),
}))
export const listForumComments = (token, id, after) => request(`${base}/${id}/comentarios` + (after ? '?despues=' + after : ''), { token })
export const sendForumComment = (token, id, texto) => changed(request(`${base}/${id}/comentarios`, {
  token, method: 'POST', body: JSON.stringify({ texto }),
}))
export const setForumSupport = (token, id, supported) => request(`${base}/${id}/apoyo`, { token, method: supported ? 'POST' : 'DELETE' })

const notifications = '/api/foro/notificaciones'
export const forumNotificationSummary = token => request(`${notifications}/resumen`, { token })
export const listForumNotifications = (token, before) => request(notifications + (before ? '?antes=' + before : ''), { token })
export const readForumNotification = (token, id) => changed(request(`${notifications}/${id}/leida`, { token, method: 'POST' }))
