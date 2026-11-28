import test from 'node:test'
import assert from 'node:assert/strict'
import { sharedDiaryCount } from '../src/services/diario.js'

test('consulta solo el total de entradas del rango indicado', async () => {
  const savedFetch = globalThis.fetch
  let requestedUrl
  let requestedOptions
  globalThis.fetch = async (url, options) => {
    requestedUrl = new URL(url)
    requestedOptions = options
    return { ok: true, json: async () => ({ total: 3, entradas: [] }) }
  }
  try {
    const total = await sharedDiaryCount('jwt', { desde: '2026-11-27', hasta: '2026-11-27' })
    assert.equal(total, 3)
    assert.equal(requestedUrl.pathname, '/especialista/diario')
    assert.equal(requestedUrl.searchParams.get('desde'), new Date('2026-11-27T00:00:00').toISOString())
    const end = new Date('2026-11-27T00:00:00')
    end.setDate(end.getDate() + 1)
    assert.equal(requestedUrl.searchParams.get('hasta'), end.toISOString())
    assert.equal(requestedUrl.searchParams.get('limit'), '1')
    assert.equal(requestedOptions.headers.Authorization, 'Bearer jwt')
  } finally {
    globalThis.fetch = savedFetch
  }
})
