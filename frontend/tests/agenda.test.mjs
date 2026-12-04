import test from 'node:test'
import assert from 'node:assert/strict'
import {
  latestRejectedReschedules, rescheduleRejectionMessage, appointmentDate, appointmentEnd, bookingDateError, canCancelAppointment, canRequestReschedule,
  isProfessionalAppointmentVisible, isProfessionalRequestVisible, isUpcoming, isWorkflowWithinThreeDays,
  localDateTimeToUtc, sortedAppointments, todayKey,
} from '../src/modules/paciente/agenda/agendaModel.js'
import {
  getAppointmentNotices, saveAppointmentNotices, AgendaError, acceptAppointment, bookAppointment, cancelAppointment, conference,
  configureAvailability, createAvailability, createChangeReagenda, createFranjaChange, deleteAvailability,
  createReagenda, decideCounterproposal, decideReagenda, discardFranjaChange,
  getCounterproposalSlots, getFranjaChange, getMeetRetirement, getOffice,
  getAppointmentPayment, getAppointmentTariff, getReagendaSlots, listAppointmentPayments,
  listAppointments, listAvailability, listCounterproposals,
  listFranjaChanges, listReagendas, listSlots, listSpecialists, rejectWithCounterproposal,
  saveAppointmentTariff, saveOffice, uploadAppointmentReceipt, decideAppointmentPayment,
  paymentReceiptUrl, virtualAccess,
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
    await deleteAvailability('token-sintetico', 9)
    assert.equal(calls.length, 10)
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token-sintetico'))
    assert.match(calls[1].url, /limite=100/)
    assert.match(calls[2].url, /id_especialista=31/)
    assert.match(calls[2].url, /zona_horaria=America%2FMexico_City/)
    assert.equal(calls[3].options.method, 'POST')
    assert.equal(calls[8].options.method, 'PUT')
    assert.equal(calls[9].options.method, 'DELETE')
    assert.ok(calls.every(call => !call.url.includes('token-sintetico')))
  } finally { globalThis.fetch = saved }
})

test('conflictos y cortes de red no se presentan como reservas confirmadas', async () => {
  const saved = globalThis.fetch
  let attempts = 0
  try {
    globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ detail: 'El horario ya no está disponible.' }) })
    await assert.rejects(() => bookAppointment('demo', {}), failure => failure instanceof AgendaError && failure.status === 409)
    globalThis.fetch = async () => { attempts += 1; throw new Error('network') }
    await assert.rejects(() => bookAppointment('demo', {}), failure => failure instanceof AgendaError && failure.status === 0 && failure.message.includes('Consulta tus citas'))
    assert.equal(attempts, 1, 'una escritura con respuesta incierta no se reintenta automáticamente')
  } finally { globalThis.fetch = saved }
})

test('acciones visibles respetan estados y plazos inclusivos del backend', () => {
  const now = Date.parse('2030-06-03T09:00:00Z')
  const start = '2030-06-03T15:00:00Z'
  assert.equal(canCancelAppointment({ estado: 'confirmada', inicio_utc: start }, now), true)
  assert.equal(canCancelAppointment({ estado: 'confirmada', inicio_utc: '2030-06-03T10:59:59Z' }, now), false)
  assert.equal(canCancelAppointment({ estado: 'pendiente', inicio_utc: start, solicitud_vence: '2030-06-03T10:00:00Z' }, now), true)
  assert.equal(canCancelAppointment({ estado: 'pendiente', inicio_utc: start, solicitud_vence: '2030-06-03T08:59:59Z' }, now), false)
  assert.equal(canCancelAppointment({ estado: 'pendiente_pago', inicio_utc: start, pago_vence: '2030-06-03T10:00:00Z' }, now), true)
  assert.equal(canCancelAppointment({ estado: 'pendiente_pago', inicio_utc: start, pago_vence: '2030-06-03T08:59:59Z' }, now), false)
  assert.equal(canRequestReschedule({ estado: 'confirmada', inicio_utc: '2030-06-03T15:00:00Z' }, 'paciente', now), true)
  assert.equal(canRequestReschedule({ estado: 'confirmada', inicio_utc: '2030-06-03T14:59:59Z' }, 'paciente', now), false)
  assert.equal(canRequestReschedule({ estado: 'pendiente', inicio_utc: start }, 'paciente', now), false)
  assert.equal(localDateTimeToUtc('2030-06-03', '15:00'), new Date('2030-06-03T15:00:00').toISOString())
  assert.equal(localDateTimeToUtc('2030-02-30', '15:00'), '')
})

test('la agenda profesional oculta canceladas y solicitudes vencidas sin tocar vigentes', () => {
  const now = Date.parse('2030-06-03T09:00:00Z')
  const start = '2030-06-03T15:00:00Z'
  assert.equal(isProfessionalAppointmentVisible({ estado: 'cancelada', inicio_utc: start }, now), false)
  assert.equal(isProfessionalAppointmentVisible({ estado: 'pendiente', inicio_utc: start,
    solicitud_vence: '2030-06-03T08:59:59Z' }, now), false)
  assert.equal(isProfessionalAppointmentVisible({ estado: 'pendiente', inicio_utc: start,
    solicitud_vence: '2030-06-03T09:00:01Z' }, now), true)
  assert.equal(isProfessionalAppointmentVisible({ estado: 'pendiente_pago', inicio_utc: start,
    pago_vence: '2030-06-03T08:59:59Z' }, now), false)
  assert.equal(isProfessionalAppointmentVisible({ estado: 'confirmada', inicio_utc: start }, now), true)
  assert.equal(isProfessionalAppointmentVisible({ estado: 'completada', inicio_utc: start }, now), true)
  assert.equal(isProfessionalRequestVisible({ estado: 'rechazada' }, now), false)
  assert.equal(isProfessionalRequestVisible({ estado: 'cancelada' }, now), false)
  assert.equal(isProfessionalRequestVisible({ estado: 'pendiente', inicio_utc: start,
    solicitud_vence: '2030-06-03T08:00:00Z' }, now), false)
  assert.equal(isProfessionalRequestVisible({ estado: 'pendiente', inicio_utc: start,
    solicitud_vence: '2030-06-03T10:00:00Z' }, now), true)
})

test('cliente de pagos mantiene Bearer, tarifa, decisiones versionadas y comprobantes multipart privados', async () => {
  const savedFetch = globalThis.fetch
  const savedCreate = URL.createObjectURL
  const calls = []
  URL.createObjectURL = () => 'blob:comprobante-sintetico'
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options })
    if (new URL(url).pathname.includes('/comprobante/')) {
      return { ok: true, blob: async () => new Blob(['bytes privados'], { type: 'image/png' }) }
    }
    return { ok: true, json: async () => ({}) }
  }
  try {
    await getAppointmentTariff('token-privado')
    await saveAppointmentTariff('token-privado', 15050)
    await listAppointmentPayments('token-privado')
    await getAppointmentPayment('token-privado', 27)
    const file = new Blob(['PNG'], { type: 'image/png' })
    await uploadAppointmentReceipt('token-privado', 27, file)
    await decideAppointmentPayment('token-privado', 27, { accion: 'pedir_otro', version: 2, motivo: 'No es legible' })
    assert.equal(await paymentReceiptUrl('token-privado', 27, 2), 'blob:comprobante-sintetico')

    assert.equal(calls.length, 7)
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token-privado'))
    assert.ok(calls.every(call => !call.url.includes('token-privado')))
    assert.deepEqual(calls.slice(0, 6).map(call => [new URL(call.url).pathname, call.options.method]), [
      ['/api/agenda/tarifa', undefined], ['/api/agenda/tarifa', 'PUT'],
      ['/api/agenda/pagos', undefined], ['/api/agenda/citas/27/pago', undefined],
      ['/api/agenda/citas/27/pago/comprobante', 'POST'], ['/api/agenda/citas/27/pago', 'PATCH'],
    ])
    assert.equal(JSON.parse(calls[1].options.body).precio_centavos, 15050)
    assert.ok(calls[4].options.body instanceof FormData)
    assert.equal(calls[4].options.headers['Content-Type'], undefined, 'el navegador fija boundary para multipart')
    assert.deepEqual(JSON.parse(calls[5].options.body), { accion: 'pedir_otro', version: 2, motivo: 'No es legible' })
    assert.match(new URL(calls[6].url).pathname, /comprobante\/2$/)
  } finally {
    globalThis.fetch = savedFetch
    URL.createObjectURL = savedCreate
  }
})

test('solicitudes de agenda ocultan citas con más de 72 horas de antigüedad', () => {
  const now = Date.parse('2026-11-25T12:00:00Z')
  assert.equal(isWorkflowWithinThreeDays({ inicio_utc: '2026-11-22T12:00:00Z' }, now), true)
  assert.equal(isWorkflowWithinThreeDays({ inicio_utc: '2026-11-22T11:59:59.999Z' }, now), false)
  assert.equal(isWorkflowWithinThreeDays({ inicio_utc: '2026-11-26T12:00:00Z' }, now), true)
  assert.equal(isWorkflowWithinThreeDays({ inicio_utc: 'fecha-invalida' }, now), true)
})

test('la carga del comprobante renueva una sesión vencida y reintenta una sola vez', async () => {
  const saved = globalThis.fetch
  const calls = []
  let uploads = 0
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options })
    if (new URL(url).pathname === '/session/activity') {
      return { ok: true, json: async () => ({ access_token: 'token-renovado' }) }
    }
    uploads += 1
    if (uploads === 1) return { ok: false, status: 401, json: async () => ({ detail: 'Sesión expirada' }) }
    return { ok: true, json: async () => ({ estado_pago: 'revision' }) }
  }
  try {
    await uploadAppointmentReceipt('token-anterior', 27, new Blob(['png'], { type: 'image/png' }))
    assert.equal(uploads, 2)
    assert.equal(new URL(calls[0].url).pathname, '/api/agenda/citas/27/pago/comprobante')
    assert.equal(calls[0].options.headers.Authorization, 'Bearer token-anterior')
    assert.equal(new URL(calls[1].url).pathname, '/session/activity')
    assert.equal(calls[1].options.credentials, 'include')
    assert.equal(new URL(calls[2].url).pathname, '/api/agenda/citas/27/pago/comprobante')
    assert.equal(calls[2].options.headers.Authorization, 'Bearer token-renovado')
    assert.equal(calls[2].options.body instanceof FormData, true)
  } finally { globalThis.fetch = saved }
})

test('cliente de agenda cubre decisiones, cancelación, reagendas y cambios de franja', async () => {
  const saved = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return { ok: true, json: async () => ({}) }
  }
  try {
    await acceptAppointment('token-privado', 4)
    await cancelAppointment('token-privado', 4)
    await getMeetRetirement('token-privado', 4)
    await listCounterproposals('token-privado')
    await decideCounterproposal('token-privado', 5, 'aceptar')
    await getCounterproposalSlots('token-privado', 4, '2030-06-03', '2030-06-05', 'America/Mexico_City')
    const proposal = { motivo: 'Cambio de horario', tipo: 'bloque', inicio_utc: '2030-06-03T15:00:00Z' }
    await rejectWithCounterproposal('token-privado', 4, proposal)
    await listReagendas('token-privado')
    await getReagendaSlots('token-privado', 4, '2030-06-03', '2030-06-05', 'America/Mexico_City')
    const reschedule = { inicio_utc: '2030-06-03T15:00:00Z' }
    await createReagenda('token-privado', 4, reschedule)
    await decideReagenda('token-privado', 9, 'rechazar')
    await getOffice('token-privado')
    await saveOffice('token-privado', { ubicacion: 'Consultorio norte', direccion: 'Calle 10' })
    const change = { hora_inicio: '10:00', hora_fin: '13:00', duracion_minutos: 60 }
    await createFranjaChange('token-privado', 8, change)
    await getFranjaChange('token-privado', 12)
    await listFranjaChanges('token-privado', 8)
    await createChangeReagenda('token-privado', 12, { id_cita: 4, ...reschedule })
    await discardFranjaChange('token-privado', 12)

    assert.equal(calls.length, 18)
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token-privado'))
    assert.ok(calls.every(call => !call.url.includes('token-privado')))
    assert.deepEqual(calls.slice(0, 5).map(call => [new URL(call.url).pathname, call.options.method]), [
      ['/api/agenda/citas/4/aceptar', 'POST'],
      ['/api/agenda/citas/4/cancelar', 'POST'],
      ['/api/agenda/citas/4/retiro-meet', undefined],
      ['/api/agenda/contrapropuestas', undefined],
      ['/api/agenda/contrapropuestas/5/aceptar', 'POST'],
    ])
    assert.deepEqual(calls.map(call => [new URL(call.url).pathname, call.options.method]), [
      ['/api/agenda/citas/4/aceptar', 'POST'],
      ['/api/agenda/citas/4/cancelar', 'POST'],
      ['/api/agenda/citas/4/retiro-meet', undefined],
      ['/api/agenda/contrapropuestas', undefined],
      ['/api/agenda/contrapropuestas/5/aceptar', 'POST'],
      ['/api/agenda/citas/4/horarios-propuesta', undefined],
      ['/api/agenda/citas/4/rechazar', 'POST'],
      ['/api/agenda/reagendas', undefined],
      ['/api/agenda/citas/4/horarios-reagenda', undefined],
      ['/api/agenda/citas/4/reagendas', 'POST'],
      ['/api/agenda/reagendas/9/rechazar', 'POST'],
      ['/api/agenda/consultorio', undefined],
      ['/api/agenda/consultorio', 'PUT'],
      ['/api/agenda/franjas/8/cambios', 'POST'],
      ['/api/agenda/cambios-franja/12', undefined],
      ['/api/agenda/franjas/8/cambios', undefined],
      ['/api/agenda/cambios-franja/12/reagendas', 'POST'],
      ['/api/agenda/cambios-franja/12/descartar', 'POST'],
    ])
    assert.match(calls[5].url, /zona_horaria=America%2FMexico_City/)
    assert.deepEqual(JSON.parse(calls[6].options.body), proposal)
    assert.deepEqual(JSON.parse(calls[9].options.body), reschedule)
    assert.deepEqual(JSON.parse(calls[12].options.body), { ubicacion: 'Consultorio norte', direccion: 'Calle 10' })
    assert.deepEqual(JSON.parse(calls[13].options.body), change)
    assert.deepEqual(JSON.parse(calls[16].options.body), { id_cita: 4, ...reschedule })
    assert.equal(calls[17].options.method, 'POST')
  } finally { globalThis.fetch = saved }
})


test('preferencias de avisos se consultan y guardan con Bearer y zona', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return { ok: true, json: async () => ({ correo: false, zona_horaria: 'America/Mazatlan' }) }
  }
  try {
    await getAppointmentNotices('token-prueba')
    await saveAppointmentNotices('token-prueba', false, 'America/Mazatlan')
    assert.match(calls[0].url, /\/api\/agenda\/avisos$/)
    assert.equal(calls[0].options.headers.Authorization, 'Bearer token-prueba')
    assert.equal(calls[1].options.method, 'PUT')
    assert.deepEqual(JSON.parse(calls[1].options.body), { correo: false, zona_horaria: 'America/Mazatlan' })
  } finally { globalThis.fetch = original }
})


test('rechazar un cambio distingue propuesta, cita y pago originales', () => {
  const proposal = { id_reagenda: 9, id_cita_original: 71, estado: 'rechazada', inicio_utc: '2030-01-02T17:00:00Z' }
  const original = { id_cita: 71, estado: 'confirmada', estado_pago: 'confirmado', inicio_utc: '2030-01-01T17:00:00Z' }
  const message = rescheduleRejectionMessage(proposal, original, 'America/Mazatlan')
  assert.equal(message.title, 'Cambio de horario rechazado')
  assert.match(message.description, /1 de enero de 2030/)
  assert.match(message.description, /10:00/)
  assert.match(message.payment, /pago sigue confirmado/)
  assert.doesNotMatch(message.description, /2 de enero/)
  const archived = rescheduleRejectionMessage(proposal, { ...original, estado: 'cancelada' }, 'America/Mazatlan')
  assert.match(archived.description, /cancelada/)
  assert.equal(archived.payment, '')
  const outsideList = rescheduleRejectionMessage({ ...proposal, estado_cita_original: 'confirmada', inicio_cita_original: original.inicio_utc, pago_cita_original: 'confirmado' }, null, 'America/Mazatlan')
  assert.equal(outsideList.description, message.description)
  assert.equal(outsideList.payment, message.payment)
  assert.equal(rescheduleRejectionMessage({ ...proposal, estado: 'pendiente' }, original), null)
})

test('un cambio posterior pendiente o aceptado sustituye el aviso del rechazo anterior', () => {
  const rejected = { id_reagenda: 8, id_cita_original: 71, estado: 'rechazada' }
  assert.deepEqual(latestRejectedReschedules([rejected]), [rejected])
  for (const estado of ['pendiente', 'aceptada', 'preparando']) {
    assert.deepEqual(latestRejectedReschedules([{ ...rejected, id_reagenda: 9, estado }, rejected]), [])
  }
})

test('cliente envía tipo manual al proponer una reagenda', async () => {
  const original = globalThis.fetch
  let call
  globalThis.fetch = async (url, options) => {
    call = { url, options }
    return { ok: true, json: async () => ({ id_reagenda: 12 }) }
  }
  try {
    const proposal = { inicio_utc: '2030-06-04T17:00:00Z', tipo: 'manual' }
    await createReagenda('token-sintetico', 8, proposal)
    assert.equal(new URL(call.url).pathname, '/api/agenda/citas/8/reagendas')
    assert.equal(call.options.method, 'POST')
    assert.equal(call.options.headers.Authorization, 'Bearer token-sintetico')
    assert.deepEqual(JSON.parse(call.options.body), proposal)
  } finally { globalThis.fetch = original }
})


test('aceptar una solicitud envia la modalidad elegida por la profesional', async () => {
  const saved = globalThis.fetch
  let sent
  globalThis.fetch = async (url, options) => {
    sent = options
    return { ok: true, status: 200, json: async () => ({ estado: 'preparando' }) }
  }
  try {
    await acceptAppointment('token-sintetico', 101, 'virtual')
    assert.equal(sent.method, 'POST')
    assert.deepEqual(JSON.parse(sent.body), { modalidad: 'virtual' })
  } finally { globalThis.fetch = saved }
})
