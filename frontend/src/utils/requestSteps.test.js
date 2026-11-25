import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STEP_COUNT, optionSummary, priceDiffText, recommendedOption, sameOption, serverErrorStep, stepSummary, validateStep, vehicleOptionErrors } from './requestSteps.js'
import { vehicleAdvice } from './cargoPlan.js'

const NOW = new Date('2026-11-23T10:00:00').getTime()
const at = (hours) => {
  const d = new Date(NOW + hours * 3600000)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const FORM = {
  pickupAddress: '서울 강남구 테헤란로 1', pickupDetailAddress: '', pickupZonecode: '06000', pickupSido: '서울', pickupSigungu: '강남구',
  deliveryAddress: '부산 해운대구 센텀로 1', deliveryDetailAddress: '', deliveryZonecode: '48000', deliverySido: '부산', deliverySigungu: '해운대구',
  pickupContactName: '김상차', pickupContactPhone: '010-1111-2222', deliveryContactName: '박하차', deliveryContactPhone: '010-3333-4444',
  cargoType: 'GENERAL', cargoDescription: '', cargoTemperature: 'CHILLED', requiredVehicleType: '', requiredTonnage: '5',
  pickupAt: at(3), deliveryDueAt: at(10), notes: '', paymentMethod: 'RECEIPT', excludedCargoConfirmed: true, title: '',
}
const item = (id, extra = {}) => ({ id, from: 'pickup', name: '모터 부품', packaging: 'BOX', quantity: '40', weight: '5000', unloads: {}, ...extra })
const ctx = (over = {}) => ({
  form: FORM, stopIds: [], cargoItems: [item(0)], roundTrip: false,
  coordinates: { [FORM.pickupAddress]: { lat: 37, lng: 127 }, [FORM.deliveryAddress]: { lat: 35, lng: 129 } },
  now: NOW, distanceKm: 286.4, distanceError: '', vehicle: { count: 1, tonnage: '5', vehicleType: '' }, optionName: '추천안',
  providedCount: 0, providedRows: [], availability: { count: 0 }, providedSelection: null, providedSelectionKey: 'k',
  ...over,
})
const withStop = (over = {}, formOver = {}) => ctx({
  stopIds: ['stop1'],
  form: { ...FORM, stop1Address: '대전 유성구 1', stop1Zonecode: '34000', stop1Sido: '대전', stop1Sigungu: '유성구',
    stop1ContactName: '최경유', stop1ContactPhone: '010-5555-6666', stop1ScheduledAt: at(5), ...formOver },
  coordinates: { [FORM.pickupAddress]: { lat: 37, lng: 127 }, [FORM.deliveryAddress]: { lat: 35, lng: 129 }, '대전 유성구 1': { lat: 36, lng: 127 } },
  cargoItems: [item(0, { unloads: { stop1: 10 } })],
  ...over,
})
const keys = (errors) => errors.map((e) => e.key)
const msg = (errors, key) => errors.find((e) => e.key === key)?.message
const previewTiming = {
  data: { stops: [{ minimumAt: at(5), value: at(5) }], delivery: { minimumAt: at(8), value: at(8) } },
  loading: false, error: '', ready: true,
}
test('경유·하차 자동 시각으로 진행하고 직접 입력은 자동 최소 시각 이전이면 차단한다', () => {
  const automatic = withStop({ timing: previewTiming }, { stop1ScheduledAt: '', deliveryAt: '' })
  assert.deepEqual(validateStep(3, automatic), [])
  assert.ok(keys(validateStep(3, withStop({ timing: previewTiming }, { stop1ScheduledAt: at(4) }))).includes('stop1ScheduledAt'))
  assert.ok(keys(validateStep(3, withStop({ timing: previewTiming }, { deliveryAt: at(7) }))).includes('deliveryAt'))
  assert.deepEqual(validateStep(3, withStop({ timing: previewTiming }, { deliveryAt: at(9) })), [])
})
test('계산 중에는 다음 단계로 넘어갈 수 없으며 계산값을 요약에 표시한다', () => {
  assert.ok(keys(validateStep(3, withStop({ timing: { data: null, loading: true } }))).includes('deliveryAt'))
  const summary = stepSummary(3, withStop({ timing: previewTiming }, { stop1ScheduledAt: '', deliveryAt: '' }))
  assert.match(summary, /예상 하차/)
  assert.match(summary, /자동/)
})

test('예상 하차 시각은 비워둘 수 있고 직접 지정 시 상차·경유·기한 순서를 검사한다', () => {
  assert.deepEqual(validateStep(3, ctx({ form: { ...FORM, deliveryAt: '' } })), [])
  assert.ok(keys(validateStep(3, ctx({ form: { ...FORM, deliveryAt: at(2) } }))).includes('deliveryAt'))
  assert.ok(keys(validateStep(3, ctx({ form: { ...FORM, deliveryAt: at(11) } }))).includes('deliveryAt'))
  assert.deepEqual(validateStep(3, ctx({ form: { ...FORM, deliveryAt: at(7) } })), [])
  assert.ok(keys(validateStep(3, withStop({}, { deliveryAt: at(4) }))).includes('stop1ScheduledAt'))
})

test('완성된 입력은 모든 단계를 통과한다', () => {
  for (let n = 1; n <= STEP_COUNT; n++) assert.deepEqual(validateStep(n, ctx()), [], `step ${n}`)
  for (let n = 1; n <= STEP_COUNT; n++) assert.deepEqual(validateStep(n, withStop()), [], `stop step ${n}`)
})

test('1단계: 주소 · 담당자 · 거리 오류', () => {
  const e = validateStep(1, ctx({ form: { ...FORM, pickupAddress: '', deliveryContactPhone: '010-12' }, distanceError: '도로 거리를 조회하지 못했어요.' }))
  assert.equal(msg(e, 'pickupAddress'), '상차지 주소를 검색해서 선택해 주세요.')
  assert.equal(msg(e, 'deliveryContactPhone'), '최종 하차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
  assert.equal(msg(e, 'distance'), '도로 거리를 조회하지 못했어요.')
  // 이름 · 연락처가 둘 다 비면 문구는 이름 칸 한 번, 연락처 칸은 표시만
  const both = validateStep(1, ctx({ form: { ...FORM, pickupContactName: ' ', pickupContactPhone: '' } }))
  assert.equal(msg(both, 'pickupContactName'), '상차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
  assert.equal(msg(both, 'pickupContactPhone'), '')
  assert.equal(msg(validateStep(1, ctx({ form: { ...FORM, pickupDetailAddress: 'a'.repeat(256) } })), 'pickupDetailAddress'), '상세 주소는 255자 이하로 입력해 주세요.')
})

test('1단계: 거리 조회 중은 [다음]을 막지 않고 등록 때만 막는다', () => {
  assert.deepEqual(validateStep(1, ctx({ distanceKm: null })), [])
  assert.equal(msg(validateStep(1, ctx({ distanceKm: null }), { submit: true }), 'distance'), '주소를 선택하고 도로 거리 조회가 완료될 때까지 기다려 주세요.')
})

test('1단계: 경유지 주소 · 좌표 · 담당자', () => {
  const e = validateStep(1, withStop({ coordinates: {} }, { stop1ContactPhone: '' }))
  assert.ok(keys(e).includes('stop1Address'))
  assert.equal(msg(e, 'stop1ContactPhone'), '경유지 1 담당자 이름과 연락처 11자리를 입력해 주세요.')
})

test('2단계: 수량은 1 이상의 정수 (소수 불가)', () => {
  for (const quantity of ['1.5', '0', '-1', '', 'abc']) {
    assert.ok(keys(validateStep(2, ctx({ cargoItems: [item(0, { quantity })] }))).includes('cargo.0.quantity'), quantity)
  }
  assert.equal(msg(validateStep(2, ctx({ cargoItems: [item(0, { quantity: '2.5' })] })), 'cargo.0.quantity'), '수량은 1 이상의 정수로 입력해 주세요.')
  assert.deepEqual(validateStep(2, ctx({ cargoItems: [item(0, { quantity: '7' })] })), [])
})

test('2단계: 무게는 0.01 이상 · 소수 둘째 자리까지 · 정수부 8자리까지', () => {
  const w = (weight) => msg(validateStep(2, ctx({ cargoItems: [item(0, { weight })] })), 'cargo.0.weight')
  assert.equal(w('0.001'), '총 무게는 소수점 둘째 자리까지 입력해 주세요.')
  assert.equal(w('0'), '총 무게는 0.01kg 이상으로 입력해 주세요.')
  assert.equal(w('0.00'), '총 무게는 0.01kg 이상으로 입력해 주세요.')
  assert.equal(w('123456789'), '총 무게는 99,999,999.99kg 이하로 입력해 주세요.')
  assert.equal(w(''), '총 무게를 입력해 주세요.')
  assert.equal(w('0.01'), undefined)
  assert.equal(w('99999999.99'), undefined)
  assert.equal(w('00012.5'), undefined)
})

test('2단계: 경유지 하차 수량은 0부터 남은 수량까지 정수', () => {
  const e = (unloads) => validateStep(2, withStop({ cargoItems: [item(0, { quantity: '40', unloads })] }))
  assert.ok(keys(e({ stop1: 2.5 })).includes('cargo.0.unload.stop1'))
  assert.ok(keys(e({ stop1: -1 })).includes('cargo.0.unload.stop1'))
  assert.ok(keys(e({ stop1: 41 })).includes('cargo.0.unload.stop1'))
  assert.deepEqual(e({ stop1: 40 }), [])
})

test('2단계: 글자 수 · 품목 · 온도', () => {
  const e = validateStep(2, ctx({ form: { ...FORM, cargoType: 'OTHER', cargoTemperature: '' }, cargoItems: [item(0, { name: 'a'.repeat(151) })] }))
  assert.equal(msg(e, 'cargo.0.name'), '화물명은 150자 이하로 입력해 주세요.')
  assert.equal(msg(e, 'cargoDescription'), '품목이 기타인 경우 화물 설명을 입력해 주세요.')
  assert.equal(msg(e, 'cargoTemperature'), '운송 온도를 선택해 주세요.')
})

test('2단계: 포장 단위가 다르면 다른 줄의 포장 칸에 서버 문구', () => {
  const e = validateStep(2, ctx({ cargoItems: [item(0), item(1, { packaging: 'PALLET' }), item(2)] }))
  assert.deepEqual(keys(e), ['cargo.1.packaging'])
  assert.equal(msg(e, 'cargo.1.packaging'), '한 운송 요청의 포장 단위는 같아야 합니다.')
})

test('2단계: 작업 없는 경유지', () => {
  const e = validateStep(2, withStop({ cargoItems: [item(0)] }))
  assert.equal(msg(e, 'stopWork.stop1'), '경유지 1에서 싣거나 내릴 화물을 지정해 주세요.')
})

test('3단계: 시각 순서 (서버 문구)', () => {
  assert.equal(msg(validateStep(3, ctx({ form: { ...FORM, pickupAt: at(0.5) } })), 'pickupAt'), '상차 희망 시각은 지금부터 1시간 이후로 골라 주세요.')
  assert.equal(msg(validateStep(3, ctx({ form: { ...FORM, pickupAt: '' } })), 'pickupAt'), '상차 희망 시각을 입력해 주세요.')
  assert.equal(msg(validateStep(3, ctx({ form: { ...FORM, deliveryDueAt: at(2) } })), 'deliveryDueAt'), '도착 희망 시각은 상차 희망 시각 이후여야 합니다.')
  assert.deepEqual(validateStep(3, ctx({ form: { ...FORM, deliveryDueAt: FORM.pickupAt } })), [])
  assert.equal(msg(validateStep(3, withStop({}, { stop1ScheduledAt: at(3) })), 'stop1ScheduledAt'), '경유지 예정 시각은 직전 지점의 시각보다 늦어야 합니다.')
  assert.equal(msg(validateStep(3, withStop({}, { stop1ScheduledAt: at(11) })), 'stop1ScheduledAt'), '경유지 예정 시각은 최종 도착 예정 시각이나 기한을 넘을 수 없습니다.')
  assert.equal(msg(validateStep(3, withStop({}, { stop1ScheduledAt: '' })), 'stop1ScheduledAt'), '경유 예정 시각을 입력해 주세요.')
})

test('3단계: 열어 둔 사이 상차 시각이 1시간 안으로 들어오면 다시 실패', () => {
  assert.deepEqual(validateStep(3, ctx()), [])
  assert.ok(keys(validateStep(3, ctx({ now: NOW + 2.5 * 3600000 }))).includes('pickupAt'))
})

test('4단계: 톤수 부족은 막고, 모집 수는 포장 수량 이하', () => {
  const short = validateStep(4, ctx({ cargoItems: [item(0, { weight: '7000' })] }))
  assert.equal(msg(short, 'requiredTonnage'), '선택한 5톤으로는 실을 수 없어요. 8톤 이상을 골라 주세요.')
  assert.equal(msg(validateStep(4, ctx({ vehicle: { count: 41, tonnage: '5', vehicleType: '' } })), 'vehicleCount'), '모집 기사 수는 전체 포장 수량을 넘을 수 없어요.')
  // 25톤을 넘으면 몇 톤 이상인지 말하지 않음 (원래 문구)
  assert.equal(msg(validateStep(4, ctx({ cargoItems: [item(0, { weight: '30000', quantity: '1' })], vehicle: { count: 1, tonnage: '25', vehicleType: '' } })), 'requiredTonnage'), '선택한 25톤으로는 실을 수 없어요.')
})

test('5단계: 회사 차량 0대면 통과, 선택 전이면 기존 등록 문구', () => {
  assert.deepEqual(validateStep(5, ctx({ availability: { count: 0 } })), [])
  const e = validateStep(5, ctx({ providedCount: 1, availability: { count: 2 }, providedRows: [{ vehicleNumber: '', vehicleId: null }] }))
  assert.equal(msg(e, 'provided'), '회사 차량을 제공할 운송 계획을 선택해 주세요.')
})

test('6단계: 결제 · 동의 · 이름 40자 · 요청 사항 500자', () => {
  const e = validateStep(6, ctx({ form: { ...FORM, paymentMethod: '', excludedCargoConfirmed: false, title: 'a'.repeat(41), notes: 'a'.repeat(501) } }))
  assert.deepEqual(keys(e), ['title', 'paymentMethod', 'excludedCargoConfirmed', 'notes'])
  assert.equal(msg(e, 'title'), '이 건 이름은 40자 이하로 입력해 주세요.')
  assert.equal(msg(e, 'notes'), '요청 사항은 500자 이하로 입력해 주세요.')
})

test('요약 한 줄', () => {
  assert.equal(stepSummary(1, withStop({ roundTrip: true })), '서울 강남구 → 경유 1 → 부산 해운대구 · 약 286.4 km · 왕복')
  assert.equal(stepSummary(2, ctx({ cargoItems: [item(0), item(1, { name: '볼트', quantity: '0', weight: '' })] })), '모터 부품 외 1건 · 박스 40개 · 5,000 kg · 냉장')
})

test('서버 오류를 단계 · 견적 · 맨 위로 나눈다', () => {
  assert.deepEqual(serverErrorStep('반납 기한은 자동 계산된 최소 시각 이전으로 지정할 수 없습니다.'), { kind: 'step', step: 5 })
  assert.deepEqual(serverErrorStep('차량 인수·반납 주소를 검색해 선택해 주세요.'), { kind: 'step', step: 5 })
  assert.deepEqual(serverErrorStep('조건이 변경됐어요. 견적을 다시 조회하고 확인해 주세요.'), { kind: 'quote' })
  assert.deepEqual(serverErrorStep('견적이 만료됐거나 서버가 재시작됐어요. 견적을 다시 조회하고 확인해 주세요.'), { kind: 'quote' })
  assert.deepEqual(serverErrorStep('차량 계획이 변경됐어요. 견적을 다시 조회해 주세요.'), { kind: 'quote' })
  assert.deepEqual(serverErrorStep('다른 운송에서 예약한 차량입니다.'), { kind: 'step', step: 5, recheckVehicles: true })
  assert.deepEqual(serverErrorStep('선택 차량의 예약 일정이 겹칩니다. 다른 차량을 선택해 주세요.'), { kind: 'step', step: 5, recheckVehicles: true })
  assert.deepEqual(serverErrorStep('조건과 일정에 맞는 회사 차량이 부족합니다.'), { kind: 'step', step: 5, recheckVehicles: true })
  assert.equal(serverErrorStep('경유지 예정 시각은 직전 지점의 시각보다 늦어야 합니다.').step, 3)
  assert.equal(serverErrorStep('한 운송 요청의 포장 단위는 같아야 합니다.').step, 2)
  assert.equal(serverErrorStep('최대 동시 적재량이 요청 차량의 적재 한도를 초과합니다.').step, 4)
  assert.equal(serverErrorStep('알 수 없는 오류'), null)
})

const plan = (weight, quantity = '40', extra = {}) => ({ cargoItems: [item(0, { weight, quantity, ...extra })], stopIds: [], roundTrip: false, temperature: 'CHILLED' })
const adviceOf = (p) => vehicleAdvice(p.cargoItems, p.stopIds, 1, p.temperature, { roundTrip: p.roundTrip })

test('추천안: 1대 톤수 · 나눈 대수 · 온도에 맞는 차종', () => {
  assert.deepEqual(recommendedOption(adviceOf(plan('5200')), ''), { count: 1, tonnage: '8', vehicleType: 'REFRIGERATED' })
  // 냉동 차량을 냉장 요청에 대체하지 않고 같은 형태의 냉장 차종으로 바꾼다.
  assert.deepEqual(recommendedOption(adviceOf(plan('5200')), 'FREEZER'), { count: 1, tonnage: '8', vehicleType: 'REFRIGERATED' })
  assert.equal(recommendedOption(adviceOf(plan('5200')), 'FREEZER_WING_BODY').vehicleType, 'REFRIGERATED_WING_BODY')
  assert.equal(recommendedOption(adviceOf(plan('5200')), 'WING_BODY').vehicleType, 'REFRIGERATED_WING_BODY')
  // 온도가 상온이면 직접 정한 차종 그대로
  assert.equal(recommendedOption(vehicleAdvice(plan('5200').cargoItems, [], 1, 'AMBIENT'), 'WING_BODY').vehicleType, 'WING_BODY')
  const split = recommendedOption(adviceOf(plan('40000')), '')
  assert.equal(split.count, 2)
  assert.equal(split.tonnage, '25')
  // 포장 1개가 25톤을 넘으면 추천안 없음 · 화물 없음도 없음
  assert.equal(recommendedOption(adviceOf(plan('30000', '1')), ''), null)
  assert.equal(recommendedOption(null, ''), null)
})

test('같은 차량 구성', () => {
  assert.ok(sameOption({ count: 1, tonnage: '8', vehicleType: '' }, { count: 1, tonnage: '8', vehicleType: '' }))
  assert.ok(!sameOption({ count: 1, tonnage: '8', vehicleType: '' }, { count: 2, tonnage: '8', vehicleType: '' }))
  assert.ok(!sameOption({ count: 1, tonnage: '8', vehicleType: 'REFRIGERATED' }, { count: 1, tonnage: '8', vehicleType: 'FREEZER' }))
  assert.ok(!sameOption(null, { count: 1, tonnage: '8', vehicleType: '' }))
})

test('운송비 차이: 정말 적을 때만 "적어요"', () => {
  assert.equal(priceDiffText(400000, 412000, '추천안'), '추천안이 12,000원 적어요')
  assert.equal(priceDiffText(412000, 400000, '추천안'), '12,000원 많아요')
  assert.equal(priceDiffText(412000, 412000, '추천안'), '운송비가 같아요')
  assert.equal(priceDiffText(null, 412000, '추천안'), '')
  assert.equal(priceDiffText(412000, undefined, '직접 정한 안'), '')
})

test('직접 정한 안이 불가능한 이유 · 요약', () => {
  const p = plan('5200')
  assert.deepEqual(vehicleOptionErrors({ count: 1, tonnage: '8', vehicleType: '' }, p), [])
  assert.equal(vehicleOptionErrors({ count: 1, tonnage: '1', vehicleType: '' }, p)[0].message, '선택한 1톤으로는 실을 수 없어요. 8톤 이상을 골라 주세요.')
  assert.equal(vehicleOptionErrors({ count: 41, tonnage: '25', vehicleType: '' }, p)[0].message, '모집 기사 수는 전체 포장 수량을 넘을 수 없어요.')
  assert.equal(optionSummary('추천안', { count: 1, tonnage: '3.5', vehicleType: 'REFRIGERATED' }), '추천안 · 1대 · 3.5톤 · 냉장탑차')
  assert.equal(optionSummary('직접 정한 안', { count: 2, tonnage: '8', vehicleType: '' }), '직접 정한 안 · 2대 · 8톤 · 무관')
  assert.equal(optionSummary('직접 정한 안', { count: 2, tonnage: '8', vehicleType: '' }, 'CHILLED'), '직접 정한 안 · 2대 · 8톤 · 냉장 무관')
  assert.equal(stepSummary(4, ctx()), '추천안 · 1대 · 5톤 · 냉장 무관')
  assert.equal(vehicleOptionErrors({ count: 1, tonnage: '8', vehicleType: 'FREEZER' }, p)[0].key, 'requiredVehicleType')
  assert.equal(stepSummary(4, ctx({ vehicle: { count: 2, tonnage: '8', vehicleType: 'REFRIGERATED' }, optionName: '직접 정한 안', sharedLoad: true })), '직접 정한 안 · 2대 · 8톤 · 냉장탑차 · 다른 화물과 함께 운송 허용')
})
