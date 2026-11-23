import { uploadLimitMB, uploadLimitBytes } from './uploadLimits.js'
import { request } from './api.js'

export function activityCalendar(token, desde, hasta) {
  const params = new URLSearchParams({ desde, hasta })
  return request('/api/v1/actividades/calendario?' + params, { token })
}

export function upcomingActivities(token, { q = '', offset = 0 } = {}) {
  const params = new URLSearchParams({ q, offset: String(offset) })
  return request('/api/v1/actividades/proximas?' + params, { token })
}

export function applyToActivity(token, id) {
  return request('/api/v1/actividades/' + id + '/solicitudes', { token, method: 'POST' })
}


export function estadoPago(token, id) {
  return request('/api/v1/actividades/' + id + '/pago', { token })
}

export function subirComprobante(token, id, archivo) {
  if (archivo.size > uploadLimitBytes()) return Promise.reject(new Error(`El comprobante supera ${uploadLimitMB()} MB.`))
  const body = new FormData()
  body.append('archivo', archivo)
  return request('/api/v1/actividades/' + id + '/pago/comprobante', { token, body, method: 'POST', timeoutMs: 30000 })
}

export function rutaComprobante(id, paciente, version) {
  return '/api/v1/actividades/' + id + '/pagos/' + paciente + '/comprobante/' + version
}

export function revisarPago(token, id, paciente, decision) {
  return request('/api/v1/actividades/' + id + '/pagos/' + paciente, {
    token, method: 'PATCH', body: JSON.stringify(decision),
  })
}
