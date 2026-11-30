import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDayIndex,
  franjaChanges,
  incomingReagendas,
  meetFailures,
  pendingReviews,
  pendingRequests,
  pendingWorkshopRequests,
  workshopPaymentReviews,
  workshopRequests,
} from '../src/modules/profesional/inicio/inicioModelPro.js'

const ZONA = 'America/Mazatlan'
const AHORA = new Date('2026-11-21T18:00:00Z').getTime()

test('solo las solicitudes vigentes que no son nuestras propuestas cuentan como pendientes', () => {
  const citas = [
    { id_cita: 6, estado: 'pendiente', solicitud_vence: '2026-11-23T01:00:00Z', inicio_utc: '2026-11-27T23:00:00Z', nombre_paciente: 'Iolao', modalidad: 'virtual' },
    { id_cita: 7, estado: 'pendiente', solicitud_vence: '2026-11-21T01:00:00Z', inicio_utc: '2026-11-27T23:00:00Z' },
    { id_cita: 8, estado: 'pendiente', solicitud_vence: null, inicio_utc: '2026-11-27T23:00:00Z' },
    { id_cita: 4, estado: 'pendiente', solicitud_vence: '2026-11-23T01:00:00Z', inicio_utc: '2026-11-26T18:00:00Z' },
    { id_cita: 9, estado: 'pendiente', solicitud_vence: '2026-11-24T01:00:00Z', inicio_utc: '2026-11-26T16:00:00Z' },
    { id_cita: 1, estado: 'confirmada', inicio_utc: '2026-11-22T17:00:00Z' },
  ]
  const lista = pendingRequests(citas, [{ id_cita_propuesta: 4 }], [{ id_cita_propuesta: 9 }], ZONA, AHORA)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].id_cita, 6)
  assert.equal(lista[0].tipo, 'solicitud')
  assert.equal(lista[0].nombre_paciente, 'Iolao')
  assert.equal(lista[0].fecha, '2026-11-22', 'el vence del 23 nov 01:00Z cae el 22 nov en Mazatlán')
})

test('solo las reagendas de pacientes y sin vencer esperan nuestra respuesta', () => {
  const reagendas = [
    { id_reagenda: 1, id_cita_original: 8, solicitante: 'paciente', estado: 'pendiente', solicitud_vence: '2026-11-24T01:00:00Z', inicio_utc: '2026-11-26T16:00:00Z', modalidad: 'virtual' },
    { id_reagenda: 2, id_cita_original: 9, solicitante: 'especialista', estado: 'pendiente', solicitud_vence: '2026-11-24T01:00:00Z', inicio_utc: '2026-11-26T16:00:00Z', modalidad: 'virtual' },
    { id_reagenda: 3, id_cita_original: 10, solicitante: 'paciente', estado: 'aceptada', solicitud_vence: '2026-11-24T01:00:00Z', inicio_utc: '2026-11-26T16:00:00Z', modalidad: 'virtual' },
    { id_reagenda: 4, id_cita_original: 11, solicitante: 'paciente', estado: 'pendiente', solicitud_vence: '2026-11-21T01:00:00Z', inicio_utc: '2026-11-26T16:00:00Z', modalidad: 'virtual' },
  ]
  const citas = [{ id_cita: 8, nombre_paciente: 'Iolao' }]
  const lista = incomingReagendas(reagendas, citas, ZONA, AHORA)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].id, 1)
  assert.equal(lista[0].tipo, 'reagenda')
  assert.equal(lista[0].nombre_paciente, 'Iolao', 'el nombre sale de la cita original')
  assert.equal(lista[0].fecha, '2026-11-23')
})

test('solo los comprobantes en revisión vigentes y de futuras citas se revisan a tiempo', () => {
  const pagos = [
    { id_cita: 7, estado_pago: 'revision', comprobante_version: 1, comprobante_nombre: 'transferencia.png', pago_vence: '2026-11-23T03:00:00Z', fecha_inicio: '2026-11-25T23:00:00Z' },
    { id_cita: 8, estado_pago: 'pendiente', comprobante_version: 0, pago_vence: '2026-11-23T03:00:00Z', fecha_inicio: '2026-11-25T23:00:00Z' },
    { id_cita: 9, estado_pago: 'revision', comprobante_version: 0, pago_vence: '2026-11-23T03:00:00Z', fecha_inicio: '2026-11-25T23:00:00Z' },
    { id_cita: 10, estado_pago: 'revision', comprobante_version: 1, pago_vence: '2026-11-21T01:00:00Z', fecha_inicio: '2026-11-25T23:00:00Z' },
    { id_cita: 11, estado_pago: 'revision', comprobante_version: 1, pago_vence: '2026-11-23T03:00:00Z', fecha_inicio: '2026-11-20T23:00:00Z' },
  ]
  const citas = [{ id_cita: 7, nombre_paciente: 'Mariana López' }]
  const lista = pendingReviews(pagos, citas, ZONA, AHORA)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].id_cita, 7)
  assert.equal(lista[0].tipo, 'comprobante')
  assert.equal(lista[0].nombre_paciente, 'Mariana López')
  assert.equal(lista[0].fecha, '2026-11-22', 'la revisión vence el 22 nov en Mazatlán')
})

test('las citas con fallo de Meet se marcan en su propio día y solo si siguen vigentes', () => {
  const citas = [
    { id_cita: 5, estado: 'cancelada', meet_preparacion_fallida: true, inicio_local: '2026-11-24T16:00', inicio_utc: '2026-11-24T23:00:00Z', fin_utc: '2026-11-25T00:00:00Z', nombre_paciente: 'Iolao' },
    { id_cita: 6, estado: 'confirmada', meet_preparacion_fallida: false, inicio_local: '2026-11-24T10:00', inicio_utc: '2026-11-24T17:00:00Z', fin_utc: '2026-11-24T18:00:00Z' },
    { id_cita: 7, estado: 'cancelada', meet_preparacion_fallida: true, inicio_local: '2026-11-20T16:00', inicio_utc: '2026-11-20T23:00:00Z', fin_utc: '2026-11-21T00:00:00Z' },
  ]
  const lista = meetFailures(citas, ZONA, AHORA)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].id_cita, 5)
  assert.equal(lista[0].tipo, 'meet')
  assert.equal(lista[0].fecha, '2026-11-24')
})

test('los cambios de franja en curso se marcan en la fecha de la franja', () => {
  const franjas = [
    { id_franja: 1, fecha: '2026-11-23', hora_inicio: '09:00:00', cambio_pendiente: true },
    { id_franja: 2, fecha: '2026-11-24', hora_inicio: '16:00:00', cambio_pendiente: false },
    { id_franja: 3, fecha: '2026-11-25', hora_inicio: '10:00:00' },
  ]
  const lista = franjaChanges(franjas)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].id, 1)
  assert.equal(lista[0].tipo, 'cambio_franja')
  assert.equal(lista[0].fecha, '2026-11-23')
  assert.equal(lista[0].hora, '09:00')
  assert.deepEqual(franjaChanges(null), [])
})

test('las solicitudes de taller vigentes suman el conteo y viven en el día de hoy', () => {
  assert.deepEqual(workshopRequests([{ solicitudes: 2 }, { solicitudes: 1 }, {}], '2026-11-21'),
    [{ tipo: 'taller', fecha: '2026-11-21', cantidad: 3 }])
  assert.deepEqual(workshopRequests([{ solicitudes: 4, estado: 'Cerrado' }], '2026-11-21'), [])
  assert.deepEqual(workshopRequests([{ solicitudes: 0 }], '2026-11-21'), [])
  assert.deepEqual(workshopRequests(null, '2026-11-21'), [])
  assert.deepEqual(workshopRequests([{ solicitudes: 5 }], ''), [])
})

test('el aviso del Inicio cuenta solo solicitudes de actividades abiertas', () => {
  assert.equal(pendingWorkshopRequests([{ solicitudes: 2 }, { estado: 'Cerrado', solicitudes: 9 }, {}]), 2)
  assert.equal(pendingWorkshopRequests(null), 0)
  assert.equal(pendingWorkshopRequests([{ solicitudes: '3' }]), 3)
})

test('los comprobantes de actividades por revisar viven en el día de hoy', () => {
  assert.deepEqual(workshopPaymentReviews([{ comprobantes_pendientes: 2 }, {}, { comprobantes_pendientes: 1 }], '2026-11-21'),
    [{ tipo: 'pago_taller', fecha: '2026-11-21', cantidad: 3 }])
  assert.deepEqual(workshopPaymentReviews([{ comprobantes_pendientes: 0 }], '2026-11-21'), [])
  assert.deepEqual(workshopPaymentReviews(null, '2026-11-21'), [])
  assert.deepEqual(workshopPaymentReviews([{ comprobantes_pendientes: 5 }], ''), [])
})

test('el índice del especialista agrupa citas, sesiones y pendientes sin contar la cita cancelada', () => {
  const index = buildDayIndex({
    citas: [
      { id_cita: 1, estado: 'confirmada', inicio_local: '2026-11-23T10:00', inicio_utc: '2026-11-23T17:00:00Z' },
      { id_cita: 5, estado: 'cancelada', inicio_local: '2026-11-24T16:00', inicio_utc: '2026-11-24T23:00:00Z' },
    ],
    sesiones: [{ id_actividad: 1, fecha: '2026-11-23', hora: '09:00:00' }],
    pagos: [{ tipo: 'meet', id_cita: 5, fecha: '2026-11-24' }],
    cambios: [{ tipo: 'taller', fecha: '2026-11-21', cantidad: 1 }],
    today: '2026-11-21',
  })
  assert.equal(index.get('2026-11-23').citas.length, 1)
  assert.equal(index.get('2026-11-23').sesiones.length, 1)
  assert.equal(index.get('2026-11-24').citas.length, 0, 'la cita con fallo de Meet está cancelada')
  assert.deepEqual(index.get('2026-11-24').pendientes.map(item => item.tipo), ['meet'])
  assert.deepEqual(index.get('2026-11-21').pendientes.map(item => item.tipo), ['taller'])
  assert.equal(index.get('2026-11-30'), undefined)
})
