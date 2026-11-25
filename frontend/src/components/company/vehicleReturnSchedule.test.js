import { test } from 'node:test'
import assert from 'node:assert/strict'
import { occursOn, returnScheduleEntry, scheduleEntry } from './vehicleScheduleData.js'

const row = { shipmentId: 10, shipmentStatus: 'COMPLETED', assignmentStatus: 'COMPLETED',
  pickupAt: '2030-01-01T09:00:00', deliveryAt: '2030-01-01T12:00:00', deliveredAt: '2030-01-01T12:10:00',
  deliveryAddress: '하차지', vehicleLoanStatus: 'RETURNING', vehicleReturnWorkEndsAt: '2030-01-01T12:00:00',
  vehicleReturnStartedAt: '2030-01-01T12:15:00', vehicleReturnDueAt: '2030-01-02T01:00:00',
  vehicleReturnAddress: '차고지', vehicleReturnFromAddress: '왕복 운송의 마지막 작업 지점' }

test('하차 완료 시각과 차량 반납 구간은 구분하고 반납 다음날도 일정에 표시한다', () => {
  assert.equal(scheduleEntry(row).endAt, row.deliveredAt)
  const returning = returnScheduleEntry(row, Date.parse('2030-01-01T15:00:00'))
  assert.equal(returning.from, row.vehicleReturnFromAddress)
  assert.equal(returning.to, '차고지')
  assert.equal(returning.startAt, row.vehicleReturnStartedAt)
  assert.equal(returning.endAt, row.vehicleReturnDueAt)
  assert.equal(occursOn(returning, new Date(2030, 0, 2)), true)
  assert.equal(returnScheduleEntry({ ...row, vehicleLoanStatus: 'CANCELLED' }), null)
})

test('기한이 지나도 미반납은 종료 미정으로 유지하고 실제 회사 확인이 있어야 종료한다', () => {
  const overdue = returnScheduleEntry(row, Date.parse('2030-01-02T02:00:00'))
  assert.equal(overdue.endAt, null)
  assert.equal(overdue.closed, false)
  assert.equal(occursOn(overdue, new Date(2030, 0, 3)), true)
  const confirmed = returnScheduleEntry({ ...row, vehicleLoanStatus: 'RETURNED', vehicleReturnedAt: '2030-01-02T03:00:00' })
  assert.equal(confirmed.endAt, '2030-01-02T03:00:00')
  assert.equal(confirmed.closed, true)
})
