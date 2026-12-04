import test from 'node:test'
import assert from 'node:assert/strict'

const stored = () => {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), values }
}

test('cada pestana conserva solo un UUID y lo recupera al recargar', async () => {
  const previous = globalThis.window
  const storage = stored()
  globalThis.window = { sessionStorage: storage }
  try {
    const first = await import('../src/services/tabSession.js?first-tab')
    const id = first.tabSessionContext()
    assert.match(id, /^[0-9a-f-]{36}$/)
    assert.equal(first.tabSessionContext(), id)
    const reloaded = await import('../src/services/tabSession.js?reloaded-tab')
    assert.equal(reloaded.tabSessionContext(), id)
    assert.deepEqual([...storage.values.values()], [id])
    const secondStorage = stored()
    globalThis.window = { sessionStorage: secondStorage }
    const second = await import('../src/services/tabSession.js?second-tab')
    assert.notEqual(second.tabSessionContext(), id)
  } finally { globalThis.window = previous }
})

test('nuevo acceso separa una pestana duplicada sin cambiar el contexto original', async () => {
  const previous = globalThis.window
  const storage = stored()
  globalThis.window = { sessionStorage: storage }
  try {
    const original = await import('../src/services/tabSession.js?original')
    const originalId = original.tabSessionContext()
    const duplicate = await import('../src/services/tabSession.js?duplicate')
    assert.equal(duplicate.tabSessionContext(), originalId)
    assert.notEqual(duplicate.beginTabSession(), originalId)
    assert.equal(original.tabSessionContext(), originalId)
  } finally { globalThis.window = previous }
})

test('sin sessionStorage mantiene aislamiento en memoria', async () => {
  const previous = globalThis.window
  globalThis.window = { sessionStorage: { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } } }
  try {
    const tab = await import('../src/services/tabSession.js?blocked')
    assert.equal(tab.tabSessionContext(), tab.tabSessionContext())
  } finally { globalThis.window = previous }
})
