import test from 'node:test'
import assert from 'node:assert/strict'
import {
  actionableChanges,
  actionablePayments,
  activityPaymentAlerts,
  activityDateEvents,
  buildDayIndex,
  markerCounts,
  missingDiaryEntry,
  nextSession,
  resumenActividadesInscritas,
  resumenInicioPaciente,
  zoneDayKey,
} from '../src/modules/paciente/inicio/inicioModel.js'
import { citasParaCalendario } from '../src/modules/paciente/agenda/agendaModel.js'
import { etiquetaAbrirActividad } from '../src/modules/paciente/actividades/actividadesTexto.js'

const ZONA = 'America/Mazatlan'
const AHORA = new Date('2026-11-21T18:00:00Z').getTime()

test('las claves de fecha de vencimientos usan la zona de la agenda, no el reloj local', () => {
  assert.equal(zoneDayKey('2026-11-22T05:30:00Z', ZONA), '2026-11-21')
  assert.equal(zoneDayKey('2026-11-22T14:00:00Z', ZONA), '2026-11-22')
  assert.equal(zoneDayKey('no es fecha', ZONA), '')
  assert.equal(zoneDayKey('', ZONA), '')
})

test('solo los comprobantes vigentes son pendientes y se marcan en su vencimiento', () => {
  const citas = [
    { id_cita: 1, estado: 'pendiente_pago', estado_pago: 'pendiente', pago_vence: '2026-11-25T18:00:00Z', inicio_utc: '2026-11-27T16:00:00Z' },
    { id_cita: 2, estado: 'pendiente_pago', estado_pago: 'confirmado', pago_vence: '2026-11-25T18:00:00Z', inicio_utc: '2026-11-27T16:00:00Z' },
    { id_cita: 3, estado: 'pendiente_pago', estado_pago: 'pendiente', pago_vence: '2026-11-20T18:00:00Z', inicio_utc: '2026-11-27T16:00:00Z' },
    { id_cita: 4, estado: 'confirmada', estado_pago: 'confirmado', inicio_utc: '2026-11-27T16:00:00Z' },
  ]
  const pagos = actionablePayments(citas, ZONA, AHORA)
  assert.equal(pagos.length, 1)
  assert.equal(pagos[0].id_cita, 1)
  assert.equal(pagos[0].fecha, '2026-11-25')
  assert.equal(pagos[0].tipo, 'pago')
})

test('el aviso de pago solo incluye aprobaciones vigentes que esperan comprobante', () => {
  const actividades = [
    { id: 80, nombre: 'Pago pendiente', solicitud: 'Pendiente de pago', estado: 'Publicado', fecha_fin: '2027-01-10', fecha_pago_inicio: '2026-11-29', fecha_pago_fin: '2026-11-30' },
    { id: 81, nombre: 'Otro comprobante', solicitud: 'Requiere otro comprobante', estado: 'Publicado', fecha_fin: '2027-01-10' },
    { id: 82, nombre: 'En revisión', solicitud: 'Pago en revisión', estado: 'Publicado', fecha_fin: '2027-01-10' },
    { id: 83, nombre: 'Cerrada', solicitud: 'Pendiente de pago', estado: 'Cerrado', fecha_fin: '2027-01-10' },
    { id: 84, nombre: 'Terminada', solicitud: 'Pendiente de pago', estado: 'Publicado', fecha_fin: '2020-01-10' },
  ]
  const avisos = activityPaymentAlerts(actividades)
  assert.deepEqual(avisos.map(item => item.id), [80, 81])
  assert.equal(avisos[0].fecha_pago_fin, '2026-11-30')
  assert.deepEqual(activityPaymentAlerts(null), [])
})

test('el Inicio muestra hasta cuatro inscripciones vigentes y deja el resto en Mis actividades', () => {
  const actividades = [
    ...Array.from({ length: 6 }, (_, i) => ({
      id: 90 + i, inscrito: true, estado: 'Publicado', fecha_fin: '2027-01-10',
    })),
    { id: 97, inscrito: true, estado: 'Cerrado', fecha_fin: '2027-01-10' },
    { id: 98, inscrita: true, estado: 'Publicado', fecha_fin: '2020-01-10' },
  ]
  const resumen = resumenActividadesInscritas(actividades)
  assert.deepEqual(resumen.visibles.map(item => item.id), [90, 91, 92, 93])
  assert.equal(resumen.total, 6)
  assert.deepEqual(resumenActividadesInscritas(null), { visibles: [], total: 0 })
})

test('los avisos de pago y las inscripciones comparten el límite de cuatro del Inicio', () => {
  const actividades = [
    ...Array.from({ length: 3 }, (_, i) => ({
      id: 70 + i, solicitud: 'Pendiente de pago', estado: 'Publicado', fecha_fin: '2027-01-10',
    })),
    ...Array.from({ length: 4 }, (_, i) => ({
      id: 90 + i, inscrito: true, estado: 'Publicado', fecha_fin: '2027-01-10',
    })),
  ]
  const resumen = resumenInicioPaciente(actividades)
  assert.equal(resumen.avisos.length + resumen.inscritas.length, 4)
  assert.deepEqual(resumen.avisos.map(item => item.id), [70, 71, 72])
  assert.deepEqual(resumen.inscritas.map(item => item.id), [90])
  assert.equal(resumen.ocultas, 3)
  const muchosAvisos = resumenInicioPaciente([
    ...Array.from({ length: 5 }, (_, i) => ({ id: 70 + i, solicitud: 'Pendiente de pago', estado: 'Publicado', fecha_fin: '2027-01-10' })),
    ...actividades.slice(3),
  ])
  assert.equal(muchosAvisos.avisos.length, 4)
  assert.equal(muchosAvisos.inscritas.length, 0)
  assert.equal(muchosAvisos.ocultas, 5)
  assert.deepEqual(resumenInicioPaciente(null), { avisos: [], inscritas: [], ocultas: 0 })
})

test('solo los cambios de la especialista y sin vencer cuentan como pendientes', () => {
  const contra = [
    { id_cita_propuesta: 10, id_especialista: 3, estado: 'pendiente', solicitud_vence: '2026-11-22T18:00:00Z', inicio_utc: '2026-11-24T16:00:00Z', modalidad: 'virtual' },
    { id_cita_propuesta: 11, id_especialista: 3, estado: 'pendiente', solicitud_vence: '2026-11-20T18:00:00Z', inicio_utc: '2026-11-24T16:00:00Z', modalidad: 'virtual' },
    { id_cita_propuesta: 12, id_especialista: 3, estado: 'aceptada', solicitud_vence: '2026-11-22T18:00:00Z', inicio_utc: '2026-11-24T16:00:00Z', modalidad: 'virtual' },
  ]
  const reagendas = [
    { id_reagenda: 5, id_cita_original: 7, solicitante: 'especialista', estado: 'pendiente', solicitud_vence: '2026-11-23T18:00:00Z', inicio_utc: '2026-11-28T16:00:00Z', modalidad: 'presencial' },
    { id_reagenda: 6, id_cita_original: 8, solicitante: 'paciente', estado: 'pendiente', solicitud_vence: '2026-11-23T18:00:00Z', inicio_utc: '2026-11-28T16:00:00Z', modalidad: 'presencial' },
  ]
  const cambios = actionableChanges(contra, reagendas, ZONA, AHORA)
  assert.deepEqual(cambios.map(item => item.id).sort((a, b) => a - b), [5, 10])
  assert.equal(cambios.find(item => item.id === 10).fecha, '2026-11-22')
  assert.equal(cambios.find(item => item.id === 5).origen, 'reagenda')
  assert.equal(cambios.find(item => item.id === 5).id_cita_original, 7)
})

test('el diario solo marca pendiente cuando hoy no tiene registro', () => {
  assert.equal(missingDiaryEntry([], '2026-11-21'), true)
  assert.equal(missingDiaryEntry([{ fecha: '2026-11-21T08:30' }], '2026-11-21'), false)
  assert.equal(missingDiaryEntry([{ fecha: '2026-11-20T08:30' }], '2026-11-21'), true)
  assert.equal(missingDiaryEntry(null, '2026-11-21'), true)
  assert.equal(missingDiaryEntry([], ''), false)
})

test('el índice agrupa por fecha, omite canceladas y acumula marcadores', () => {
  const index = buildDayIndex({
    citas: [
      { id_cita: 1, estado: 'confirmada', inicio_local: '2026-11-24T10:00', inicio_utc: '2026-11-24T17:00:00Z' },
      { id_cita: 2, estado: 'cancelada', inicio_local: '2026-11-24T12:00', inicio_utc: '2026-11-24T19:00:00Z' },
      { id_cita: 3, estado: 'pendiente', inicio_utc: '2026-11-24T17:00:00Z' },
    ],
    sesiones: [
      { id_actividad: 9, fecha: '2026-11-24', hora: '09:00:00', modalidad: 'En línea' },
      { id_actividad: 9, fecha: '2026-12-01', hora: '09:00:00', modalidad: 'Presencial' },
    ],
    fichas: [
      { id_ficha: 31, fecha: '2026-11-24', titulo: 'Práctica', tipo: 'Actividad', nombre: 'Curso' },
    ],
    fechas: [{ id_actividad: 9, fecha: '2026-11-24', etiqueta: 'Inicio', inscrito: true }],
    pagos: [{ tipo: 'pago', id_cita: 4, fecha: '2026-11-25' }],
    cambios: [{ tipo: 'cambio', id: 5, fecha: '2026-11-24' }],
    diario: true,
    today: '2026-11-24',
  })

  const dia = index.get('2026-11-24')
  assert.equal(dia.citas.length, 2, 'la cita cancelada no se cuenta')
  assert.equal(dia.sesiones.length, 1)
  assert.equal(dia.fichas.length, 1)
  assert.equal(dia.fechas.length, 1)
  assert.deepEqual(dia.pendientes.map(item => item.tipo).sort(), ['cambio', 'diario'])
  assert.deepEqual(markerCounts(dia), { citas: 2, sesiones: 1, fichas: 1, fechas: 1, pendientes: 2 })
  assert.equal(markerCounts(index.get('2026-11-25')).pendientes, 1)
  assert.equal(index.get('2026-12-01').sesiones.length, 1)
  assert.equal(index.get('2026-11-30'), undefined)
})

test('solo se marcan las fechas de inscripciones vigentes y sin sesión ese día', t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-25T12:00:00Z') })
  const actividades = [
    { id: 1, nombre: 'Curso', tipo_programa: 'Curso', estado: 'Publicado', fecha_inicio: '2026-11-24', fecha_fin: '2026-12-01', inscrito: true },
    { id: 2, nombre: 'Evento', tipo_programa: 'Evento', estado: 'Publicado', fecha_inicio: '2026-12-01', fecha_fin: '2026-12-01' },
    { id: 3, nombre: 'Borrador', tipo_programa: 'Taller', estado: 'Borrador', fecha_inicio: '2026-11-25', fecha_fin: null, inscrito: true },
    { id: 4, nombre: 'Historial', tipo_programa: 'Curso', estado: 'Cerrado', fecha_inicio: '2026-12-01', fecha_fin: '2026-12-01', inscrito: true },
    { id: 5, nombre: 'Taller', tipo_programa: 'Taller', estado: 'Publicado', fecha_inicio: '2026-12-01', fecha_fin: null, inscrita: true },
  ]
  const sesiones = [{ id_actividad: 1, fecha: '2026-11-24' }]
  const eventos = activityDateEvents(actividades, sesiones, '2026-11-01', '2026-12-31')
  assert.deepEqual(eventos.map(item => [item.id_actividad, item.fecha, item.etiqueta, item.inscrito]), [
    [1, '2026-12-01', 'Cierre', true],
    [5, '2026-12-01', 'Inicio', true],
  ])
  assert.deepEqual(activityDateEvents(actividades, sesiones, '2026-12-02', '2026-12-31'), [])
})

test('las rejillas omiten psicología, también cuando la profesional es psicóloga', () => {
  const citas = [
    { id_cita: 1, id_especialista: 3 },
    { id_cita: 2, id_especialista: 4 },
    { id_cita: 5, id_especialista: 3, especialidad: 'Psicología' },
  ]
  const especialistas = [
    { id_especialista: 3, especialidad: 'Nutrición' },
    { id_especialista: 4, especialidad: 'Psicología' },
  ]
  assert.deepEqual(citasParaCalendario(citas, especialistas).map(item => item.id_cita), [1])
  assert.deepEqual(citasParaCalendario(citas, [], 'Psicóloga'), [])
  assert.deepEqual(citasParaCalendario(citas, [], 'Nutrióloga').map(item => item.id_cita), [1, 2])
})

test('los botones de actividades usan el tipo de programa con respaldo coherente', () => {
  assert.equal(etiquetaAbrirActividad('Curso'), 'Abrir curso')
  assert.equal(etiquetaAbrirActividad('Taller'), 'Abrir taller')
  assert.equal(etiquetaAbrirActividad('Evento'), 'Abrir evento')
  assert.equal(etiquetaAbrirActividad('Conferencia'), 'Abrir conferencia')
  assert.equal(etiquetaAbrirActividad('Otro'), 'Más información')
  assert.equal(etiquetaAbrirActividad(''), 'Más información')
})

test('la próxima sesión es la primera desde hoy con hora más temprana', () => {
  const sesiones = [
    { id_actividad: 1, fecha: '2026-11-23', hora: '10:00:00' },
    { id_actividad: 2, fecha: '2026-11-21', hora: '08:00:00' },
    { id_actividad: 3, fecha: '2026-11-23', hora: '08:00:00' },
    { id_actividad: 4, fecha: '2026-11-19', hora: '08:00:00' },
  ]
  assert.equal(nextSession(sesiones, '2026-11-21').id_actividad, 2)
  assert.equal(nextSession([], '2026-11-21'), null)
  assert.equal(nextSession(null, '2026-11-21'), null)
})
