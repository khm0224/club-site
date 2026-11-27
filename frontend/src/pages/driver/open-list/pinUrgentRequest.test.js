import test from 'node:test'
import assert from 'node:assert/strict'
import { pinUrgentRequest } from './pinUrgentRequest.js'

const rows = Array.from({ length: 10 }, (_, i) => ({ shipmentId: i + 1 }))

test('현재 페이지의 긴급 요청을 첫 행으로 이동하고 중복 없이 10건 유지', () => {
  const mixed = pinUrgentRequest(rows, rows[6], 1)
  assert.equal(mixed.length, 10)
  assert.equal(mixed[0].request, rows[6])
  assert.equal(mixed.filter(r => r.pinned).length, 1)
  assert.deepEqual(mixed.slice(1).map(r => r.request), rows.filter(r => r !== rows[6]))
})
test('현재 페이지 밖의 긴급 요청은 한 건 추가하고 기존 10건의 순서 보존', () => {
  const urgent = { shipmentId: 99 }
  const mixed = pinUrgentRequest(rows, urgent, 1)
  assert.equal(mixed.length, 11)
  assert.equal(mixed[0].request, urgent)
  assert.deepEqual(mixed.slice(1).map(r => r.request), rows)
})
test('긴급 대상 없음·필터 제외·다음 페이지에서는 일반 목록 그대로', () => {
  assert.deepEqual(pinUrgentRequest(rows, null, 1).map(r => r.request), rows)
  assert.deepEqual(pinUrgentRequest(rows, rows[6], 2).map(r => r.request), rows)
  assert.equal(pinUrgentRequest([], null, 1).length, 0)
  assert.equal(pinUrgentRequest([], rows[0], 1).length, 1)
})
