import test from 'node:test'
import assert from 'node:assert/strict'
import { RECURRING_MSG, recurringFieldOf, validateRecurring } from '../src/utils/recurringForm.js'

const today = '2026-11-23'
const ok = { days: ['TUE'], pickupTime: '09:00', startDate: '2026-11-24', endDate: '2027-02-21', confirmed: true }

test('valid form has no errors', () => {
  assert.deepEqual(validateRecurring(ok, today), {})
})
test('each rule uses the server wording, in screen order', () => {
  const errs = validateRecurring({ days: [], pickupTime: '', startDate: '', endDate: '', confirmed: false }, today)
  assert.deepEqual(Object.keys(errs), ['days', 'pickupTime', 'startDate', 'endDate', 'confirmed'])
  assert.equal(errs.days, '반복 요일을 한 개 이상 골라 주세요.')
  assert.equal(errs.confirmed, '위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요.')
})
test('dates: start today is fine, past start / end before start / past end / over 366 days are not', () => {
  assert.deepEqual(validateRecurring({ ...ok, startDate: today, endDate: today }, today), {})
  assert.equal(validateRecurring({ ...ok, startDate: '2026-11-22' }, today).startDate, RECURRING_MSG.startPast)
  assert.equal(validateRecurring({ ...ok, endDate: '2026-11-23', startDate: '2026-11-24' }, today).endDate, RECURRING_MSG.endBeforeStart)
  assert.equal(validateRecurring({ ...ok, startDate: '2026-11-24', endDate: '2027-11-25' }, today).endDate, undefined) // 366일
  assert.equal(validateRecurring({ ...ok, startDate: '2026-11-24', endDate: '2027-11-26' }, today).endDate, RECURRING_MSG.periodLong)
})
test('server messages map to fields; unknown ones do not', () => {
  assert.equal(recurringFieldOf('종료일은 시작일 이후여야 합니다.'), 'endDate')
  assert.equal(recurringFieldOf('시작일은 오늘 이후여야 합니다.'), 'startDate')
  assert.equal(recurringFieldOf('기간은 최대 366일까지 정할 수 있습니다.'), 'endDate')
  assert.equal(recurringFieldOf('차량 대수는 1대 이상 10대 이하로 입력해 주세요.'), 'vehicleCount')
  assert.equal(recurringFieldOf('우선 배정할 수 있는 기사가 아닙니다.'), 'preferDriver')
  assert.equal(recurringFieldOf('위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요.'), 'confirmed')
  assert.equal(recurringFieldOf('인증을 완료해야 정기 배송을 만들 수 있습니다.'), undefined)
  assert.equal(recurringFieldOf(undefined), undefined)
})
