import test from 'node:test'
import assert from 'node:assert/strict'
import { scheduleEntry, daySegments, occursOn, scheduleRangeLabel } from '../src/components/company/vehicleScheduleData.js'

const row = { shipmentId: 7, shipmentStatus: 'ASSIGNED', assignmentStatus: 'ACCEPTED', pickupAt: '2026-11-25T23:30:00', deliveryAt: '2026-11-26T02:15:00' }
const day = date => new Date(`${date}T00:00:00`)
test('calendar labels show computed and manually specified arrival times, including next-day dates', () => {
  assert.equal(scheduleRangeLabel(scheduleEntry({ ...row, deliveryTimeSource: 'AUTO' })), '23:30 ~ 11.26 02:15')
  const manual=scheduleEntry({ ...row, deliveryAt: '2026-11-25T23:50:00', deliveryTimeSource: 'MANUAL' })
  assert.equal(scheduleRangeLabel(manual), '23:30 ~ 23:50')
  assert.equal(manual.deliveryTimeSource, 'MANUAL')
  assert.equal(scheduleRangeLabel(scheduleEntry({ ...row, deliveryAt: null })), '23:30 ~ 종료 미정')
})
test('night transport splits at midnight and preserves minutes and the selected request', () => {
  const event = scheduleEntry(row)
  const first = daySegments([event], day('2026-11-25'))[0]
  const next = daySegments([event], day('2026-11-26'))[0]
  assert.equal(first.startHour, 23.5)
  assert.equal(first.endHour, 24)
  assert.equal(next.startHour, 0)
  assert.equal(next.endHour, 2.25)
  assert.equal(next.continued, true)
  assert.equal(next.event.id, 7)
  assert.equal(occursOn(event, day('2026-11-27')), false)
})
test('midnight arrival does not occupy the following day', () => {
  assert.equal(occursOn(scheduleEntry({ ...row, deliveryAt: '2026-11-26T00:00:00' }), day('2026-11-26')), false)
})
test('delivery deadline never becomes an invented estimated end', () => {
  const event = scheduleEntry({ ...row, deliveryAt: null, deliveryDueAt: '2026-11-26T12:00:00' })
  assert.equal(event.endAt, null)
  assert.equal(event.unknownEnd, true)
  assert.equal(daySegments([event], day('2026-11-26'))[0].endHour, 0)
})
test('actual transport timestamps take priority without relabeling estimates as actual', () => {
  const event = scheduleEntry({ ...row, pickedUpAt: '2026-11-25T23:45:00', deliveredAt: '2026-11-26T03:20:00', assignmentStatus: 'COMPLETED' })
  assert.equal(event.startAt, '2026-11-25T23:45:00')
  assert.equal(event.endAt, '2026-11-26T03:20:00')
  assert.equal(event.pickupAt, row.pickupAt)
  assert.equal(event.status, '완료')
})
test('overlapping transports occupy separate lanes', () => {
  const events = [scheduleEntry(row), scheduleEntry({ ...row, shipmentId: 8 })]
  const segments = daySegments(events, day('2026-11-25'))
  assert.equal(segments[0].lanes, 2)
  assert.notEqual(segments[0].lane, segments[1].lane)
})
test('cancelled unknown duration stays on its start day; cancelled assignment does not appear confirmed', () => {
  const event = scheduleEntry({ ...row, assignmentStatus: 'CANCELLED', deliveryAt: null })
  assert.equal(event.status, '취소')
  assert.equal(occursOn(event, day('2026-11-26')), false)
})
