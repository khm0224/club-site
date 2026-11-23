import test from 'node:test'
import assert from 'node:assert/strict'
import { urgencyOf, urgentChipsOf, urgentRecruitingCount } from '../src/utils/recruitment.js'

const now = Date.parse('2026-11-23T14:45:00+09:00')
const H = 3600000
const at = (ms) => new Date(ms).toISOString()
const labels = (rows) => urgentChipsOf(rows, now).map((c) => `${c.label}:${c.tone}`)
const near = at(now + 3 * H) // 12시간 안
const far = at(now + 30 * H) // 12시간 밖

test('REQUESTED within 12h → 긴급 모집 (red)', () => {
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: near, urgent: true, urgentSurcharge: false }]), ['긴급 모집:red'])
})
test('paid + within 12h → both chips', () => {
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: near, urgent: true, urgentSurcharge: true }]), ['긴급 모집:red', '할증:neutral'])
})
test('paid + far → 긴급 할증 only (neutral)', () => {
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: far, urgent: true, urgentSurcharge: true }]), ['긴급 할증:neutral'])
})
test('ASSIGNED within 12h → no 긴급 모집', () => {
  assert.deepEqual(labels([{ status: 'ASSIGNED', pickupAt: near, urgent: false, urgentSurcharge: false }]), [])
  assert.deepEqual(labels([{ status: 'ASSIGNED', pickupAt: near, urgent: true, urgentSurcharge: true }]), ['긴급 할증:neutral'])
})
test('not urgent at all → no chip', () => {
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: far, urgent: false, urgentSurcharge: false }]), [])
  assert.deepEqual(labels([]), [])
  assert.deepEqual(labels(null), [])
})
test('old data without urgentSurcharge: urgent is read as paid (nothing disappears)', () => {
  assert.deepEqual(labels([{ status: 'COMPLETED', pickupAt: far, urgent: true }]), ['긴급 할증:neutral'])
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: far, urgent: false }]), [])
})
test('skew fallback: server urgent but neither auto nor paid by the clock → 긴급 모집', () => {
  // 서버는 12시간 안이라 봤는데 화면 시계로는 12시간 1분 전
  const r = { status: 'REQUESTED', pickupAt: at(now + 12 * H + 60000), urgent: true, urgentSurcharge: false }
  assert.deepEqual(urgencyOf(r, now), { auto: true, paid: false })
  assert.deepEqual(labels([r]), ['긴급 모집:red'])
})
test('exactly 12h before pickup is urgent, a moment earlier is not', () => {
  const r = { status: 'REQUESTED', pickupAt: at(now + 12 * H), urgent: false, urgentSurcharge: false }
  assert.equal(urgencyOf(r, now).auto, true)
  assert.equal(urgencyOf(r, now - 1).auto, false)
})
test('overdue REQUESTED: no timed urgency (상차 지남 row handles it)', () => {
  const r = { status: 'REQUESTED', pickupAt: at(now - H), urgent: false, urgentSurcharge: false }
  assert.deepEqual(labels([r]), [])
  assert.equal(urgentRecruitingCount([r], now), 0)
  // 서버가 상차 직전에 urgent 로 내려 준 채 상차가 지나도 홈 긴급 모집 건수에는 넣지 않음 (상차 지남 줄과 겹치지 않게)
  assert.equal(urgentRecruitingCount([{ ...r, urgent: true }], now), 0)
})
test('group: some(auto) / some(paid)', () => {
  const rows = [
    { status: 'ASSIGNED', pickupAt: near, urgent: true, urgentSurcharge: true },
    { status: 'REQUESTED', pickupAt: near, urgent: true, urgentSurcharge: true },
  ]
  assert.deepEqual(labels(rows), ['긴급 모집:red', '할증:neutral'])
  assert.deepEqual(labels([rows[0]]), ['긴급 할증:neutral'])
  assert.deepEqual(labels([{ status: 'REQUESTED', pickupAt: near }, { status: 'ASSIGNED', pickupAt: far, urgentSurcharge: true }]), ['긴급 모집:red', '할증:neutral'])
})
test('home 긴급 모집 count agrees with the row chips', () => {
  const rows = [
    { status: 'REQUESTED', pickupAt: near, urgent: true, urgentSurcharge: false }, // 긴급 모집
    { status: 'REQUESTED', pickupAt: near, urgent: true, urgentSurcharge: true }, // 긴급 모집 + 할증
    { status: 'REQUESTED', pickupAt: far, urgent: true, urgentSurcharge: true }, // 할증만
    { status: 'REQUESTED', pickupAt: at(now + 12 * H + 60000), urgent: true, urgentSurcharge: false }, // 시계 차이 → 긴급 모집
    { status: 'ASSIGNED', pickupAt: near, urgent: false, urgentSurcharge: false },
    { status: 'DELIVERED', pickupAt: near },
    { status: 'REQUESTED', pickupAt: far, urgent: false, urgentSurcharge: false },
  ]
  assert.equal(urgentRecruitingCount(rows, now), 3)
  const byChip = rows.filter((r) => r.status === 'REQUESTED' && urgentChipsOf([r], now).some((c) => c.label === '긴급 모집')).length
  assert.equal(byChip, 3)
  assert.equal(urgentRecruitingCount(null, now), 0)
})
