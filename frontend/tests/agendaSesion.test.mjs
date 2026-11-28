import test from 'node:test'
import assert from 'node:assert/strict'
import { listAppointments, listSpecialists, bookAppointment } from '../src/services/agenda.js'
import { renewSession, subscribeSessionRenewal } from '../src/services/sessionRenewal.js'

const reply = (status, data) => ({ status, ok: status < 400, json: async () => data })

test('consultas concurrentes recuperan una sola vez y comparten token sin persistirlo', async () => {
  const original = globalThis.fetch
  const events = [], calls = []
  const unsubscribe = subscribeSessionRenewal(event => events.push(event))
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    if (url.endsWith('/session/activity')) {
      await new Promise(resolve => setTimeout(resolve, 10))
      assert.equal(options.credentials, 'include')
      return reply(200, { access_token: 'nuevo', expires_in: 300 })
    }
    return options.headers.Authorization === 'Bearer anterior'
      ? reply(401, { detail: 'Sesión inválida o expirada' })
      : reply(200, url.includes('especialistas') ? { especialistas: [] } : { citas: [] })
  }
  try {
    const results = await Promise.all([listAppointments('anterior', 'America/Mazatlan'), listSpecialists('anterior')])
    assert.deepEqual(results, [{ citas: [] }, { especialistas: [] }])
    assert.equal(calls.filter(call => call.url.endsWith('/session/activity')).length, 1)
    assert.equal(events.length, 1)
    assert.equal(events[0].session.access_token, 'nuevo')
    assert.equal(events[0].previousToken, 'anterior')
    await listAppointments('anterior', 'America/Mazatlan')
    assert.equal(calls.filter(call => call.url.endsWith('/session/activity')).length, 1, 'una respuesta tardía reutiliza la recuperación reciente')
  } finally { globalThis.fetch = original; unsubscribe() }
})

test('cookie vencida avisa a la app y no repite la consulta de citas', async () => {
  const original = globalThis.fetch, calls = [], events = []
  const unsubscribe = subscribeSessionRenewal(event => events.push(event))
  globalThis.fetch = async url => { calls.push(url); return reply(401, { detail: 'Sesión inválida o expirada' }) }
  try {
    await assert.rejects(listAppointments('vencido', 'America/Mazatlan'), error => error.status === 401)
    assert.equal(calls.length, 2)
    assert.equal(events[0].expired, true)
  } finally { globalThis.fetch = original; unsubscribe() }
})

test('un segundo 401 termina sin bucle y un 409 de reserva no renueva ni reenvía', async () => {
  const original = globalThis.fetch
  let calls = []
  globalThis.fetch = async url => {
    calls.push(url)
    return url.endsWith('/session/activity') ? reply(200, { access_token: 'renovado' }) : reply(401, { detail: 'Sesión inválida' })
  }
  try {
    await assert.rejects(listAppointments('anterior-rechazo', 'America/Mazatlan'), error => error.status === 401)
    assert.equal(calls.length, 3)
    calls = []
    await assert.rejects(listAppointments('renovado', 'America/Mazatlan'), /validar el acceso/)
    assert.equal(calls.length, 1, 'un token recién emitido no provoca un bucle de renovaciones')
    calls = []
    globalThis.fetch = async url => { calls.push(url); return reply(409, { detail: 'El horario ya no está disponible' }) }
    await assert.rejects(bookAppointment('vigente', { id_especialista: 1 }), error => error.status === 409)
    assert.equal(calls.length, 1)
  } finally { globalThis.fetch = original }
})

test('fallo de red al recuperar no invalida la sesión ni reenvía la reserva', async () => {
  const original = globalThis.fetch, events = [], calls = []
  const unsubscribe = subscribeSessionRenewal(event => events.push(event))
  globalThis.fetch = async url => {
    calls.push(url)
    if (url.endsWith('/session/activity')) throw new TypeError('red')
    return reply(401, { detail: 'Sesión inválida' })
  }
  try {
    await assert.rejects(bookAppointment('anterior-red', {}), /No se pudo conectar/)
    assert.equal(calls.length, 2)
    assert.equal(events.length, 0)
  } finally { globalThis.fetch = original; unsubscribe() }
})


test('una recuperación anterior no se comparte con otra identidad', async () => {
  const original = globalThis.fetch
  let count = 0
  globalThis.fetch = async () => {
    const id = ++count
    await new Promise(resolve => setTimeout(resolve, 5))
    return reply(200, { access_token: 'separado-' + id, expires_in: 300 })
  }
  try {
    const [a, b] = await Promise.all([renewSession('identidad-a'), renewSession('identidad-b')])
    assert.equal(count, 2)
    assert.notEqual(a.access_token, b.access_token)
  } finally { globalThis.fetch = original }
})
