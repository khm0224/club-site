import test from 'node:test'
import assert from 'node:assert/strict'
import { recruitmentPhase, urgentSurchargeOf } from '../src/utils/recruitment.js'

const now = Date.parse('2026-11-23T14:45:00+09:00')
test('normal recruitment becomes urgent exactly twelve hours before pickup', () => {
  const pickup = '2026-11-24T02:45:00+09:00'
  assert.equal(recruitmentPhase(pickup, now - 1), 'normal')
  assert.equal(recruitmentPhase(pickup, now), 'urgent')
})
test('a request registered at 14:45 for 17:55 starts urgent', () => {
  assert.equal(recruitmentPhase('2026-11-23T17:55:00+09:00', now), 'urgent')
})
test('pickup is the final deadline and invalid input has no stage', () => {
  const pickup = '2026-11-23T14:45:00+09:00'
  assert.equal(recruitmentPhase(pickup, now - 1), 'urgent')
  assert.equal(recruitmentPhase(pickup, now), 'closed')
  assert.equal(recruitmentPhase(pickup, now + 1), 'closed')
  assert.equal(recruitmentPhase('', now), null)
})
test('copying automatic urgency does not add a surcharge, while paid urgency is retained', () => {
  assert.equal(urgentSurchargeOf({ urgent: true, urgentSurcharge: false }), false)
  assert.equal(urgentSurchargeOf({ urgent: true, urgentSurcharge: true }), true)
  assert.equal(urgentSurchargeOf({ urgent: true }), true)
  assert.equal(urgentSurchargeOf(null), false)
})
