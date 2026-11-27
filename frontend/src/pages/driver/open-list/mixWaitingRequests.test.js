import test from 'node:test'
import assert from 'node:assert/strict'
import { mixWaitingRequests } from './mixWaitingRequests.js'

const rows = Array.from({ length: 10 }, (_, i) => ({ shipmentId: i + 1 }))
const old = Array.from({ length: 12 }, (_, i) => ({ shipmentId: i + 20 }))

test('최신 10건을 유지하고 일반 3·6·9번째 다음에 최대 3건 삽입', () => {
  const mixed = mixWaitingRequests(rows, old, 1)
  assert.equal(mixed.length, 13)
  assert.deepEqual(mixed.filter(r => !r.promoted).map(r => r.request), rows)
  assert.deepEqual(mixed.flatMap((r, i) => r.promoted ? [i] : []), [3, 7, 11])
})
test('일반 목록·후보 간 중복 제거, 후보 부족 및 빈 목록 처리', () => {
  const mixed = mixWaitingRequests(rows, [rows[0], old[0], old[0]], 1)
  assert.equal(mixed.length, 11)
  assert.equal(new Set(mixed.map(r => r.request.shipmentId)).size, 11)
  assert.equal(mixWaitingRequests([], old, 1).length, 3)
  assert.equal(mixWaitingRequests(rows, [], 1).length, 10)
  assert.equal(mixWaitingRequests([], [], 1).length, 0)
})
test('2페이지에는 삽입하지 않고 필터로 숨겨진 일반 요청도 중복 노출하지 않음', () => {
  assert.deepEqual(mixWaitingRequests(rows, old, 2).map(r => r.request), rows)
  assert.equal(mixWaitingRequests([], rows, 1, rows.map(r => r.shipmentId)).length, 0)
})
