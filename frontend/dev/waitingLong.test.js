import test from 'node:test'
import assert from 'node:assert/strict'
import { WAIT_LONG_MS, isWaitingLong, longestWaiting, waitingLongText } from '../src/utils/recruitment.js'

const now = Date.parse('2026-11-23T14:45:00+09:00')
const iso = (ms) => new Date(ms).toISOString()
const H = 3600000
const row = (over = {}) => ({ shipmentId: 1, status: 'REQUESTED', requestedAt: iso(now - 30 * H), pickupAt: iso(now + 48 * H), ...over })

test('threshold matches the server default (OpenListSettings 1440 minutes)', () => {
  assert.equal(WAIT_LONG_MS, 1440 * 60000)
})
test('23h59m is not waiting long, exactly 24h is', () => {
  assert.equal(isWaitingLong(row({ requestedAt: iso(now - WAIT_LONG_MS + 60000) }), now), false)
  assert.equal(isWaitingLong(row({ requestedAt: iso(now - WAIT_LONG_MS) }), now), true)
})
test('past pickup (or pickup right now) is not waiting long: the overdue line wins', () => {
  assert.equal(isWaitingLong(row({ pickupAt: iso(now - 60000) }), now), false)
  assert.equal(isWaitingLong(row({ pickupAt: iso(now) }), now), false)
})
test('only REQUESTED rows count', () => {
  for (const status of ['ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED']) {
    assert.equal(isWaitingLong(row({ status }), now), false, status)
  }
})
test('missing requestedAt or pickupAt is not waiting long', () => {
  assert.equal(isWaitingLong(row({ requestedAt: null }), now), false)
  assert.equal(isWaitingLong(row({ requestedAt: undefined }), now), false)
  assert.equal(isWaitingLong(row({ pickupAt: null }), now), false)
  assert.equal(isWaitingLong(null, now), false)
})
test('bundle: only some rows match → the longest-waiting matching row', () => {
  const rows = [
    row({ shipmentId: 1, requestedAt: iso(now - 2 * H) }), // 2시간: 아님
    row({ shipmentId: 2, requestedAt: iso(now - 26 * H) }), // 맞음
    row({ shipmentId: 3, requestedAt: iso(now - 40 * H), status: 'ASSIGNED' }), // 더 오래됐지만 배차됨: 아님
    row({ shipmentId: 4, requestedAt: iso(now - 30 * H) }), // 맞음, 가장 오래
    row({ shipmentId: 5, requestedAt: iso(now - 50 * H), pickupAt: iso(now - H) }), // 상차 지남: 아님
  ]
  assert.equal(longestWaiting(rows, now)?.shipmentId, 4)
})
test('bundle: no matching row → null', () => {
  assert.equal(longestWaiting([row({ requestedAt: iso(now - H) }), row({ status: 'ASSIGNED' })], now), null)
  assert.equal(longestWaiting([], now), null)
  assert.equal(longestWaiting(undefined, now), null)
})
test('row text: elapsed from the row itself', () => {
  assert.equal(waitingLongText([row({ requestedAt: iso(now - 26 * H - 13 * 60000) })], now), '기사 목록 위로 올라감 · 26시간 13분째')
  assert.equal(waitingLongText([row({ requestedAt: iso(now - WAIT_LONG_MS) })], now), '기사 목록 위로 올라감 · 24시간째')
  assert.equal(waitingLongText([row({ requestedAt: iso(now - WAIT_LONG_MS + 60000) })], now), null)
})
test('bundle text: elapsed comes from the longest-waiting matching row, not the lead (first) row', () => {
  const lead = row({ shipmentId: 10, requestedAt: iso(now - 25 * H) }) // 대표 줄 (번호가 가장 작음): 25시간
  const older = row({ shipmentId: 11, requestedAt: iso(now - 31 * H) }) // 31시간
  const assigned = row({ shipmentId: 12, requestedAt: iso(now - 60 * H), status: 'ASSIGNED' }) // 배차됨: 안 셈
  assert.equal(waitingLongText([lead, older, assigned], now), '기사 목록 위로 올라감 · 31시간째')
  // 대표 줄은 기준 전(2시간)이어도 다른 줄이 맞으면 그 줄 시간
  assert.equal(waitingLongText([row({ shipmentId: 20, requestedAt: iso(now - 2 * H) }), older], now), '기사 목록 위로 올라감 · 31시간째')
})
