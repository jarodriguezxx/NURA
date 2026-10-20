const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

export async function request(path, { token, ...options } = {}) {
  let response
  try {
    response = await fetch(API_URL + path, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers,
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Comprueba que FastAPI esté encendido.')
  }
  let data
  try { data = await response.json() } catch { throw new Error('El servidor devolvió una respuesta inesperada.') }
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'No se pudo completar la solicitud.')
  return data
}
