import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appointmentDate, appointmentEnd, bookingDateError, isUpcoming, sortedAppointments, todayKey,
} from '../src/modules/paciente/agenda/agendaModel.js'
import {
  AgendaError, bookAppointment, conference, configureAvailability, createAvailability,
  listAppointments, listAvailability, listSlots, listSpecialists, virtualAccess,
} from '../src/services/agenda.js'

test('citas y fechas usan instantes y horas devueltas, sin horario local ficticio', () => {
  const item = { id_cita: 1, inicio_utc: '2030-06-03T15:00:00Z', fin_utc: '2030-06-03T16:15:00Z',
    inicio_local: '2030-06-03T09:00:00-06:00', fin_local: '2030-06-03T10:15:00-06:00', estado: 'confirmada' }
  assert.equal(appointmentDate(item), '2030-06-03')
  assert.equal(appointmentEnd(item), '10:15')
  assert.equal(bookingDateError('2030-06-08', '2030-06-03'), '') // domingo permitido si la API ofrece bloques
  assert.equal(bookingDateError('2030-06-02', '2030-06-03'), 'No puedes reservar en una fecha pasada.')
  assert.deepEqual(sortedAppointments([{ ...item, inicio_utc: '2030-06-05T00:00:00Z' }, item])[0], item)
  assert.equal(isUpcoming({ ...item, estado: 'cancelada' }), false)
  assert.match(todayKey('UTC'), /^\d{4}-\d{2}-\d{2}$/)
})

test('cliente usa Bearer, zona, ids reales y rutas de lectura/escritura', async () => {
  const saved = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return { ok: true, json: async () => ({ citas: [], horarios: [], especialistas: [], franjas: [] }) }
  }
  try {
    await listSpecialists('token-sintetico')
    await listAppointments('token-sintetico', 'America/Mexico_City')
    await listSlots('token-sintetico', 31, '2030-06-03', 'America/Mexico_City')
    await bookAppointment('token-sintetico', { id_especialista: 31, inicio_utc: '2030-06-03T15:00:00Z', modalidad: 'presencial', zona_horaria: 'America/Mexico_City' })
    await virtualAccess('token-sintetico', 'America/Mexico_City')
    await conference('token-sintetico', 21)
    await listAvailability('token-sintetico', '2030-06-03', '2030-06-10')
    await createAvailability('token-sintetico', { tipo: 'fecha', fecha: '2030-06-03' })
    await configureAvailability('token-sintetico', 9, { modalidades: ['virtual'] })
    assert.equal(calls.length, 9)
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token-sintetico'))
    assert.match(calls[1].url, /limite=100/)
    assert.match(calls[2].url, /id_especialista=31/)
    assert.match(calls[2].url, /zona_horaria=America%2FMexico_City/)
    assert.equal(calls[3].options.method, 'POST')
    assert.equal(calls[8].options.method, 'PUT')
    assert.ok(calls.every(call => !call.url.includes('token-sintetico')))
  } finally { globalThis.fetch = saved }
})

test('conflictos y cortes de red no se presentan como reservas confirmadas', async () => {
  const saved = globalThis.fetch
  try {
    globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ detail: 'El horario ya no está disponible.' }) })
    await assert.rejects(() => bookAppointment('demo', {}), failure => failure instanceof AgendaError && failure.status === 409)
    globalThis.fetch = async () => { throw new Error('network') }
    await assert.rejects(() => bookAppointment('demo', {}), failure => failure instanceof AgendaError && failure.status === 0 && failure.message.includes('Consulta tus citas'))
  } finally { globalThis.fetch = saved }
})
