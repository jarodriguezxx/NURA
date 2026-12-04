// Only a non-secret tab identifier is persisted. Authentication stays in HttpOnly cookies.
const KEY = 'flor-de-higo-tab-session'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
let memoryContext = null

export function tabSessionContext() {
  if (typeof window === 'undefined') return null
  if (memoryContext) return memoryContext
  try {
    const stored = window.sessionStorage.getItem(KEY)
    if (UUID.test(stored || '')) memoryContext = stored
  } catch { /* Storage unavailable: keep a tab-local context in memory. */ }
  return memoryContext || beginTabSession()
}

export function beginTabSession() {
  if (typeof window === 'undefined') return null
  memoryContext = globalThis.crypto.randomUUID()
  try { window.sessionStorage.setItem(KEY, memoryContext) } catch { /* No credentials stored. */ }
  return memoryContext
}
