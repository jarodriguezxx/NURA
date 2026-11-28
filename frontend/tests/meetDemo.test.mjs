import test from 'node:test'
import assert from 'node:assert/strict'
import { enlaceMeetDemo } from '../src/modules/profesional/talleres/meetDemo.js'

test('el enlace demo es HTTPS de Meet y tiene forma de código', () => {
  const enlace = enlaceMeetDemo()
  assert.match(enlace, /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/)
})

test('cada sesión recibe un enlace distinto', () => {
  assert.notEqual(enlaceMeetDemo(), enlaceMeetDemo())
})
