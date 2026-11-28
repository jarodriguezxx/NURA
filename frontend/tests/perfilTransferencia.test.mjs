import test from 'node:test'
import assert from 'node:assert/strict'
import { updateSpecialistTransferDetails } from '../src/services/perfil.js'

test('al guardar transferencia solo envía campos editables, no datos de respuesta', async () => {
  const savedFetch = globalThis.fetch
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return {
      ok: true,
      json: async () => ({ banco: 'Banco', titular: 'Titular', clabe: '123456789012345678' }),
    }
  }

  try {
    await updateSpecialistTransferDetails('jwt', {
      banco: 'Banco',
      titular: 'Titular',
      clabe: '123456789012345678',
      actualizada_en: '2026-11-27T12:00:00Z',
      completa: true,
      cambio: false,
      politica: 'Solo lectura',
    })
    assert.equal(new URL(request.url).pathname, '/perfil/transferencia')
    assert.deepEqual(JSON.parse(request.options.body), {
      banco: 'Banco',
      titular: 'Titular',
      clabe: '123456789012345678',
    })
  } finally {
    globalThis.fetch = savedFetch
  }
})
