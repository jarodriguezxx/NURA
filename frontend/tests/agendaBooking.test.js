import test from 'node:test'
import assert from 'node:assert/strict'
import { BOOKING_TIMES, availableTimes, bookingDateError, validateBooking } from '../src/modules/paciente/agenda/agendaModel.js'
const now = new Date(2026, 10, 2, 10, 30)
const form = { date: '2026-11-03', specialist: 'nutricion', time: '10:00', modality: 'En línea' }
const existing = [{ id: 'one', date: '2026-11-03', time: '10:00', specialist: 'psicologia', status: 'Confirmada' }]

test('past, weekend, empty and impossible dates cannot be reserved', () => {
  for (const date of ['', '2026-10-30', '2026-11-07', '2026-11-08', '2026-02-30', 'invalid']) {
    assert.ok(bookingDateError(date, now))
    assert.deepEqual(availableTimes(date, [], undefined, now), [])
    assert.ok(validateBooking({ ...form, date }, [], undefined, now).date)
  }
})
test('today excludes times that have already started', () => {
  const times = availableTimes('2026-11-02', [], undefined, now)
  assert.equal(times[0], '10:31')
  assert.ok(!times.includes('10:30'))
  assert.ok(times.includes('18:30'))
  assert.ok(validateBooking({ ...form, date: '2026-11-02', time: '10:00' }, [], undefined, now).time)
})
test('patient cannot book overlapping appointments even with another specialist', () => {
  assert.ok(validateBooking(form, existing, undefined, now).time)
  const overlapping = [{ ...existing[0], time: '09:30' }]
  assert.ok(!availableTimes(form.date, overlapping, undefined, now).includes('10:00'))
  assert.ok(availableTimes(form.date, overlapping, undefined, now).includes('11:00'))
})
test('rescheduling ignores its own reservation, but never another one', () => {
  assert.deepEqual(validateBooking(form, existing, 'one', now), {})
  assert.ok(validateBooking(form, [...existing, { ...existing[0], id: 'two' }], 'one', now).time)
})
test('cancelled bookings free their slot, and selected date can be changed', () => {
  assert.deepEqual(validateBooking(form, [{ ...existing[0], status: 'Cancelada' }], undefined, now), {})
  assert.deepEqual(validateBooking({ ...form, date: '2026-11-04' }, existing, undefined, now), {})
})
test('missing time, invalid options and a fully booked day are rejected', () => {
  assert.ok(validateBooking({ ...form, time: '' }, [], undefined, now).time)
  assert.ok(validateBooking({ ...form, time: '25:15' }, [], undefined, now).time)
  assert.ok(validateBooking({ ...form, specialist: 'invalid' }, [], undefined, now).specialist)
  assert.ok(validateBooking({ ...form, modality: 'invalid' }, [], undefined, now).modality)
  const full = BOOKING_TIMES.map((time, i) => ({ ...existing[0], id: String(i), time }))
  assert.ok(validateBooking(form, full, undefined, now).time.includes('otra fecha'))
})

test('minute selection includes exact minutes and rejects overlapping intervals', () => {
  const times = availableTimes(form.date, [], undefined, now)
  assert.equal(times.length, 601)
  assert.equal(times[0], '09:00')
  assert.equal(times.at(-1), '19:00')
  assert.ok(times.includes('12:30'))
  assert.deepEqual(validateBooking({ ...form, time: '18:30' }, [], undefined, now), {})
  const occupied = availableTimes(form.date, existing, undefined, now)
  for (const time of ['09:30', '10:00', '10:30']) assert.ok(!occupied.includes(time))
  assert.ok(occupied.includes('09:00'))
  assert.ok(occupied.includes('11:00'))
})

test('arbitrary minutes are accepted only inside the window and outside conflicts', () => {
  assert.deepEqual(validateBooking({ ...form, time: '12:17' }, [], undefined, now), {})
  assert.ok(validateBooking({ ...form, time: '19:01' }, [], undefined, now).time)
  assert.ok(validateBooking({ ...form, time: '08:59' }, [], undefined, now).time)
  assert.ok(validateBooking({ ...form, time: '10:49' }, existing, undefined, now).time)
  assert.deepEqual(validateBooking({ ...form, time: '10:50' }, existing, undefined, now), {})
  assert.deepEqual(validateBooking({ ...form, time: '09:10' }, existing, undefined, now), {})
  assert.ok(validateBooking({ ...form, time: '09:11' }, existing, undefined, now).time)
})
