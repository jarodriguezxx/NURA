import test from 'node:test'
import assert from 'node:assert/strict'
import { validarFechasPrograma } from '../src/modules/profesional/talleres/validacionPrograma.js'

test('toda actividad necesita al menos una sesión con fecha', () => {
  assert.equal(validarFechasPrograma({ mixta: false, modalidad: 'En línea' }),
    'Agrega al menos una fecha para la actividad.')
  assert.equal(validarFechasPrograma({ mixta: false, modalidad: 'En línea', sesiones: [{ fecha: '', modalidad: 'En línea' }] }),
    'Asigna una fecha válida a cada sesión.')
  assert.equal(validarFechasPrograma({ mixta: false, modalidad: 'En línea', sesiones: [{ fecha: '2026-12-02', modalidad: 'En línea' }] }), '')
})

test('no se repite fecha y una modalidad simple no mezcla sesiones', () => {
  const sesion = { fecha: '2026-12-02', modalidad: 'En línea' }
  assert.equal(validarFechasPrograma({ mixta: false, modalidad: 'En línea', sesiones: [sesion, { ...sesion }] }),
    'Asigna una sola modalidad a cada fecha.')
  assert.equal(validarFechasPrograma({ mixta: false, modalidad: 'En línea', sesiones: [sesion, { fecha: '2026-12-09', modalidad: 'Presencial' }] }),
    'Las sesiones deben usar la modalidad de la actividad.')
})

test('la modalidad mixta exige una fecha en línea y otra presencial', () => {
  const enLinea = { fecha: '2026-12-02', modalidad: 'En línea' }
  const presencial = { fecha: '2026-12-09', modalidad: 'Presencial' }
  assert.equal(validarFechasPrograma({ mixta: true, modalidad: 'En línea y presencial', sesiones: [enLinea, { ...enLinea, fecha: '2026-12-09' }] }),
    'Agrega al menos una fecha en línea y una presencial.')
  assert.equal(validarFechasPrograma({ mixta: true, modalidad: 'En línea y presencial', sesiones: [enLinea, presencial] }), '')
})


test('el curso exige su inicio independiente y permite sesiones posteriores', () => {
  const programa = { mixta: false, modalidad: 'En línea', sesiones: [{ fecha: '2026-12-15', modalidad: 'En línea' }] }
  assert.equal(validarFechasPrograma({ ...programa, fechaInicio: '' }), 'Selecciona la fecha de inicio del curso.')
  assert.equal(validarFechasPrograma({ ...programa, fechaInicio: '2026-12-10' }), '')
  assert.equal(validarFechasPrograma({ ...programa, fechaInicio: '2026-12-15' }), '')
  assert.equal(validarFechasPrograma({ ...programa, fechaInicio: '2026-12-16' }), 'Las sesiones no pueden ser anteriores al inicio del curso.')
})

test('el curso requiere hora y sus sesiones no pueden empezar antes', () => {
  const curso = { modalidad: 'En línea', fechaInicio: '2027-01-10', sesiones: [{ fecha: '2027-01-10', hora: '17:00', modalidad: 'En línea' }] }
  assert.equal(validarFechasPrograma({ ...curso, horaInicio: '' }), 'Selecciona la hora de inicio del curso.')
  assert.equal(validarFechasPrograma({ ...curso, horaInicio: '25:00' }), 'Selecciona la hora de inicio del curso.')
  assert.equal(validarFechasPrograma({ ...curso, horaInicio: '18:00' }), 'Una sesión no puede comenzar antes de la hora de inicio del curso.')
  assert.equal(validarFechasPrograma({ ...curso, horaInicio: '17:00' }), '')
  assert.equal(validarFechasPrograma({ ...curso, horaInicio: '16:00' }), '')
})
