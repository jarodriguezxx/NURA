import test from 'node:test'
import assert from 'node:assert/strict'
import { avisoReservaPago, fechaHoraPago, fechaPagoDia } from '../src/components/plazoPagoActividad.js'

test('el cierre a medianoche usa Mazatlán aunque el dispositivo esté en otra zona', () => {
  const anterior = process.env.TZ
  try {
    process.env.TZ = 'Pacific/Kiritimati'
    const fecha = fechaHoraPago('2026-12-02T07:00:00Z')
    assert.match(fecha, /^2 dic 2026,/)
    assert.match(fecha, /12:00 a\.m\./)
  } finally { if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior }
})

test('la aprobación usa el plazo de la reserva y explica el límite exclusivo', () => {
  const aviso = avisoReservaPago('Paciente de prueba', {
    pago_desde: '2026-11-30T07:00:00Z', reserva_pago_hasta: '2026-12-02T07:00:00Z',
  })
  assert.match(aviso, /Inicio de pagos: 30 nov 2026/)
  assert.match(aviso, /antes del 2 dic 2026/)
  assert.match(aviso, /UTC Pacífico \(Mazatlán\)/)
  assert.doesNotMatch(aviso, /48 horas/)
})

test('una reserva antigua sin apertura muestra su vencimiento exacto', () => {
  const aviso = avisoReservaPago('Paciente de prueba', { reserva_pago_hasta: '2026-12-03T17:21:00Z' })
  assert.match(aviso, /antes del 3 dic 2026, 10:21 a\.m\./)
  assert.doesNotMatch(aviso, /Inicio de pagos/)
})

test('las fechas configuradas muestran día y hora explícitos aunque el dispositivo esté en otra zona', () => {
  const anterior = process.env.TZ
  try {
    process.env.TZ = 'Pacific/Kiritimati'
    assert.equal(fechaPagoDia('2026-11-29'), '29/11/2026 a las 00:00')
    assert.equal(fechaPagoDia('2026-11-29', { hora: '23:59' }), '29/11/2026 a las 23:59')
  } finally { if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior }
  assert.equal(fechaPagoDia(''), '')
  assert.equal(fechaPagoDia('no-fecha'), '')
})

test('una fecha ausente o inválida no inventa un plazo ni muestra Invalid Date', () => {
  assert.equal(fechaHoraPago(null), '')
  assert.equal(fechaHoraPago('fecha-inválida'), '')
  assert.match(avisoReservaPago('Paciente de prueba', {}), /Consulta el plazo en Pendientes de pago/)
})
