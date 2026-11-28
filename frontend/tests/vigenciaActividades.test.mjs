import test from 'node:test'
import assert from 'node:assert/strict'
import { actividadTerminada } from '../src/modules/paciente/actividades/vigenciaActividades.js'

const HOY = '2026-11-27'

test('una inscripción cerrada siempre cuenta como terminada', () => {
  assert.equal(actividadTerminada({ estado: 'Cerrado', fecha_fin: '2026-12-10' }, HOY), true)
})

test('solo termina al pasar la fecha de fin; hoy sigue vigente', () => {
  assert.equal(actividadTerminada({ estado: 'Publicado', fecha_fin: '2026-11-26' }, HOY), true)
  assert.equal(actividadTerminada({ estado: 'Publicado', fecha_fin: '2026-11-27' }, HOY), false)
  assert.equal(actividadTerminada({ estado: 'Publicado', fecha_fin: '2026-11-28' }, HOY), false)
})

test('sin fecha de fin válida no se inventa un vencimiento', () => {
  assert.equal(actividadTerminada({ estado: 'Publicado' }, HOY), false)
  assert.equal(actividadTerminada({ estado: 'Publicado', fecha_fin: 'no es fecha' }, HOY), false)
})
