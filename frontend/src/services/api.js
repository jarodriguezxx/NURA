import { beginTabSession, tabSessionContext } from './tabSession.js'
export const API_URL = (import.meta.env?.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

export async function request(path, { token, timeoutMs = 15000, ...options } = {}) {
  const context = options.method === 'POST' && ['/login', '/admin/login', '/auth/google'].includes(path)
    ? beginTabSession() : tabSessionContext()
  let response
  try {
    response = await fetch(API_URL + path, {
      ...options,
      credentials: options.credentials || 'include',
      headers: { ...(context ? { 'X-Nura-Tab': context } : {}), ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...options.headers,
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  let data
  try { data = await response.json() } catch { throw new Error('El servidor devolvió una respuesta inesperada.') }
  if (!response.ok) throw Object.assign(new Error(messageFrom(data)), { status: response.status })
  return data
}

// Binary download through the authenticated proxy: the JWT stays in the header,
// never in the URL, so preview images can be rendered inline.
export async function requestBlob(path, { token } = {}) {
  let response
  try {
    response = await fetch(API_URL + path, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      signal: AbortSignal.timeout(30000),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  if (!response.ok) {
    let data = null
    try { data = await response.json() } catch { data = null }
    throw new Error(messageFrom(data || {}))
  }
  return response.blob()
}

// Pydantic answers validation errors with a detail array; surface it in Spanish.
function messageFrom(data) {
  const detail = data && data.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const textos = detail.map(entry => {
      const campo = (entry.loc || []).filter(x => x !== 'body').pop()
      const lugar = campo ? `${campo === 'metas' ? 'las metas' : campo === 'pseudonimo' ? 'el pseudónimo' : campo === 'telefono' ? 'el teléfono' : campo === 'usar_pseudonimo' ? 'el pseudónimo' : `«${campo}»`}: ` : ''
      return lugar + (entry.msg || 'valor inválido')
    })
    return 'Revisa estos datos: ' + [...new Set(textos)].join('; ') + '.'
  }
  return 'No se pudo completar la solicitud.'
}
