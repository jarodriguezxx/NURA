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
export const listReports = (token, before) => request(`${base}/moderacion/reportes` + (before ? '?antes=' + before : ''), { token })
export const listModerated = (token, state, before) => request(`${base}/moderacion/contenidos?estado=${state}` + (before ? '&antes=' + before : ''), { token })
