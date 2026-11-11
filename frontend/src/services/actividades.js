import { request } from './api.js'

export function upcomingActivities(token, { q = '', offset = 0 } = {}) {
  const params = new URLSearchParams({ q, offset: String(offset) })
  return request('/api/v1/actividades/proximas?' + params, { token })
}

export function applyToActivity(token, id) {
  return request('/api/v1/actividades/' + id + '/solicitudes', { token, method: 'POST' })
}
