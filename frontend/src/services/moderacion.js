import { request } from './api.js'
import { forumChanged } from './foro.js'

const base = '/api/foro'
export const reportContent = (token, type, id, data) => request(`${base}/reportes/${type}/${id}`, {
  token, method: 'POST', body: JSON.stringify(data),
})
export const moderationSummary = token => request(`${base}/moderacion/resumen`, { token })
export const moderationContent = (token, type, id) => request(`${base}/moderacion/${type}/${id}`, { token })
export const moderationDecision = async (token, type, id, data) => {
  const saved = await request(`${base}/moderacion/${type}/${id}`, {
  token, method: 'POST', body: JSON.stringify(data),
  })
  forumChanged()
  return saved
}
export const listReports = (token, before, type, id) => {
  const query = new URLSearchParams()
  if (before) query.set('antes', before)
  if (type && id) { query.set('tipo', type); query.set('contenido_id', id) }
  return request(`${base}/moderacion/reportes` + (query.size ? '?' + query : ''), { token })
}
export const listModerated = (token, state, before) => request(`${base}/moderacion/contenidos?estado=${state}` + (before ? '&antes=' + before : ''), { token })
export const listModerationQueue = (token, group, before) => request(`${base}/moderacion/bandeja?grupo=${group}` + (before ? '&antes=' + before : ''), { token })
export const moderationStateLabel = state => state === 'Visible' ? 'Aprobado' : state === 'Pendiente' ? 'Pendiente por aprobar' : 'No aprobado'

const tags = `${base}/moderacion/etiquetas`
export const listManagedTags = token => request(tags, { token })
export const saveForumTag = (token, nombre, id) => request(tags + (id ? '/' + id : ''), {
  token, method: id ? 'PATCH' : 'POST', body: JSON.stringify({ nombre }),
})
export const deleteForumTag = (token, id) => request(`${tags}/${id}`, { token, method: 'DELETE' })
