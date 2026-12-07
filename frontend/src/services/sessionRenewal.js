import { tabSessionContext } from './tabSession.js'
import { request } from './api.js'

const listeners = new Set()
const pending = new Map()
let latestRenewal = null

export function subscribeSessionRenewal(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Only the server can restore a still-valid HttpOnly session. Never retry a
// renewal or persist its JWT; simultaneous requests share this one operation.
export function renewSession(previousToken) {
  if (!pending.has(previousToken)) {
    const context = tabSessionContext()
    const renewal = request('/session/activity', { method: 'POST' })
      .then(session => {
        if (context !== tabSessionContext()) throw Object.assign(new Error('La cuenta de esta pestaña cambió. Inicia sesión nuevamente.'), { status: 401 })
        if (!session?.access_token) throw new Error('No se pudo recuperar la sesión.')
        latestRenewal = { previousToken, session, at: Date.now() }
        for (const listener of listeners) listener({ previousToken, session })
        return session
      })
      .catch(error => {
        if (error.status === 401) {
          for (const listener of listeners) listener({ previousToken, expired: true })
        }
        throw error
      })
      .finally(() => { pending.delete(previousToken) })
    pending.set(previousToken, renewal)
  }
  return pending.get(previousToken)
}

// A freshly issued token rejected by Agenda indicates a different access problem.
// Do not create a renewal/render loop when that service keeps returning 401.
export function recoverSession(token) {
  if (latestRenewal && Date.now() - latestRenewal.at < 30_000) {
    if (latestRenewal.previousToken === token) return Promise.resolve(latestRenewal.session)
    if (latestRenewal.session.access_token !== token) return renewSession(token)
    return Promise.reject(Object.assign(new Error('No se pudo validar el acceso a la agenda. Vuelve a intentarlo.'), { status: 401 }))
  }
  return renewSession(token)
}
