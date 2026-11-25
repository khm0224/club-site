import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveReturnSettings, returnDeadlineError, returnSettingsError, setReturnSettings, vehicleReturnPayload } from './vehicleReturnSettings.js'

test('동일 장소를 선택하면 상차지 변경이 인수·반납 주소에 함께 반영된다', () => {
  assert.equal(resolveReturnSettings(undefined, '상차지 A').returnAddress, '상차지 A')
  assert.equal(resolveReturnSettings(undefined, '상차지 B').handoverAddress, '상차지 B')
  const custom = { handoverSameAsPickup: false, handoverAddress: '차고지', returnSameAsHandover: true }
  assert.equal(resolveReturnSettings(custom, '상차지 B').returnAddress, '차고지')
  assert.equal(resolveReturnSettings({ ...custom, returnSameAsHandover: false, returnAddress: '별도 반납지' }, '상차지 B').returnAddress, '별도 반납지')
})

test('자동 경로 계산 전·조회 실패·최소 기한보다 이른 입력은 등록을 막고 직접값 삭제는 자동으로 돌아간다', () => {
  const rows = [{ returnSettings: { manualReturnDueAt: '2030-01-01T10:00' } }]
  assert.match(returnSettingsError(rows, '상차지', [{ loading: true }]), /기다려/)
  assert.equal(returnSettingsError(rows, '상차지', [{ error: '경로 조회 실패' }]), '경로 조회 실패')
  const estimates = [{ minimumAt: '2030-01-01T11:00:00' }]
  assert.match(returnSettingsError(rows, '상차지', estimates), /이전으로/)
  assert.equal(returnSettingsError(setReturnSettings(rows, 0, { manualReturnDueAt: '' }), '상차지', estimates), '')
  assert.match(returnSettingsError(setReturnSettings(rows, 0, { returnSameAsHandover: false }), '상차지', estimates), /주소/)
})

test('요청에는 반납 조건과 직접값만 보내고 주소검색 메타데이터·브라우저 계산값은 제외한다', () => {
  const payload = vehicleReturnPayload({ handoverZonecode: '12345', minimumAt: '잘못된 값', instructions: '키 전달' }, '상차지')
  assert.equal(payload.returnAddress, '상차지')
  assert.equal(payload.manualReturnDueAt, null)
  assert.equal(payload.instructions, '키 전달')
  assert.equal('minimumAt' in payload, false)
  assert.equal('handoverZonecode' in payload, false)
})

test('연동 체크를 바꿔도 별도 주소와 상세 주차 위치 입력을 잃지 않는다', () => {
  const rows = [{ vehicleId: 7, returnSettings: { handoverSameAsPickup: false, handoverAddress: '차고지', handoverDetailAddress: 'A구역', returnDetailAddress: 'B구역' } }]
  const linked = setReturnSettings(rows, 0, { handoverSameAsPickup: true })
  const restored = setReturnSettings(linked, 0, { handoverSameAsPickup: false })
  const settings = resolveReturnSettings(restored[0].returnSettings, '상차지')
  assert.equal(settings.handoverAddress, '차고지')
  assert.equal(settings.handoverDetailAddress, 'A구역')
  assert.equal(settings.returnDetailAddress, 'B구역')
  assert.equal(rows[0].returnSettings.handoverSameAsPickup, false)
})

test('차량별 설정을 분리하고 차량 선택·이용 조건을 유지한다', () => {
  const rows = [{ vehicleNumber: 1, vehicleId: 7, vehicleProvisionType: 'OPTIONAL' }, { vehicleNumber: 2, vehicleId: 8 }]
  const changed = setReturnSettings(rows, 0, { contactName: '반납 담당자', manualReturnDueAt: '2030-01-01T20:00' })
  assert.equal(changed[0].vehicleId, 7)
  assert.equal(changed[0].vehicleProvisionType, 'OPTIONAL')
  assert.equal(changed[0].returnSettings.contactName, '반납 담당자')
  assert.equal(changed[1], rows[1])
  const restored = setReturnSettings(changed, 0, { manualReturnDueAt: '' })
  assert.equal(restored[0].returnSettings.manualReturnDueAt, '')
  assert.equal(restored[0].returnSettings.contactName, '반납 담당자')
})

test('계산값이 없으면 최소 시각을 지어내지 않고, 전달되면 이른 기한을 안내한다', () => {
  assert.equal(returnDeadlineError('', undefined), '')
  assert.equal(returnDeadlineError('2030-01-01T18:00', undefined), '')
  assert.equal(returnDeadlineError('2030-01-01T18:00', '2030-01-01T18:00'), '')
  assert.match(returnDeadlineError('2030-01-01T17:00', '2030-01-01T18:00'), /이전으로 지정할 수 없어요/)
})
