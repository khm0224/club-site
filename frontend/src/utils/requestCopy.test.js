import { test } from 'node:test'
import assert from 'node:assert/strict'

test('다시 요청할 때 예상 하차 시각도 복사하지 않는다', () => {
  const result = restoreRequest({ deliveryAt: '2026-11-25T15:00:00' }, { deliveryAt: '' })
  assert.equal(result.form.deliveryAt, '')
})
import { restoreRequest } from './requestCopy.js'

test('이전 요청을 복사할 때 냉장·냉동 차종을 현재 온도와 맞추고 무관은 유지한다', () => {
  const defaults = { cargoTemperature: '', requiredVehicleType: '' }
  assert.equal(restoreRequest({ cargoTemperature: 'CHILLED', requiredVehicleType: 'FREEZER' }, defaults).form.requiredVehicleType, 'REFRIGERATED')
  assert.equal(restoreRequest({ cargoTemperature: 'FROZEN', requiredVehicleType: 'WING_BODY' }, defaults).form.requiredVehicleType, 'FREEZER_WING_BODY')
  assert.equal(restoreRequest({ cargoTemperature: 'CHILLED', requiredVehicleType: null }, defaults).form.requiredVehicleType, '')
})
const empty = {
  pickupAddress: '', pickupZonecode: '', pickupContactPhone: '', pickupAt: '', deliveryAddress: '',
  deliveryZonecode: '', deliveryContactPhone: '', deliveryDueAt: '', distanceKm: '', excludedCargoConfirmed: false,
  paymentMethod: '', notes: '',
}
test('왕복 경유·회수 계획과 주소를 복원하고 일정 및 동의는 초기화', () => {
  const result = restoreRequest({
    tripType: 'ROUND_TRIP', pickupAddress: '출발', pickupZonecode: '01234', pickupLat: 37, pickupLng: 127,
    pickupContactPhone: '01012345678', pickupAt: '2026-01-01', excludedCargoConfirmed: true, distanceKm: 999,
    deliveryAddress: '도착', deliveryZonecode: '98765', paymentMethod: 'PREPAID',
    stops: [{ stopId: 50, seq: 1, address: '경유', zonecode: '54321', sido: '경기', sigungu: '수원시',
      lat: 37.1, lng: 127.1, scheduledAt: '2026-01-01', contactPhone: '01087654321' }],
    cargoItems: [
      { name: '납품', quantityUnit: 'BOX', quantity: 3, weightKg: 300, deliveryStopId: 50 },
      { name: '회수', quantityUnit: 'BOX', quantity: 2, weightKg: 200, pickupStopId: 50, returnsToOrigin: true },
      { name: '최종회수', quantityUnit: 'BOX', quantity: 1, weightKg: 100, returnsToOrigin: true },
    ],
  }, empty)
  assert.equal(result.roundTrip, true)
  assert.equal(result.form.pickupZonecode, '01234')
  assert.equal(result.form.pickupContactPhone, '010-1234-5678')
  assert.equal(result.form.stop1Zonecode, '54321')
  assert.equal(result.form.stop1ScheduledAt, '')
  assert.equal(result.form.pickupAt, '')
  assert.equal(result.form.distanceKm, '')
  assert.equal(result.form.excludedCargoConfirmed, false)
  assert.deepEqual(result.coordinates['경유'], { lat: 37.1, lng: 127.1 })
  assert.deepEqual(result.cargoItems[0].unloads, { stop1: 3 })
  assert.equal(result.cargoItems[1].from, 'stop1')
  assert.equal(result.cargoItems[1].returnsToOrigin, true)
  assert.equal(result.cargoItems[2].from, 'delivery')
  assert.equal(result.form.paymentMethod, 'PREPAID')
})
test('기존 요약 화물 형식도 이름과 수량을 채운다', () => {
  const result = restoreRequest({ cargoPackagingType: 'PALLET', cargoQuantity: 4, cargoWeightKg: 900 }, empty)
  assert.equal(result.roundTrip, false)
  assert.equal(result.cargoItems[0].name, '화물')
  assert.equal(result.cargoItems[0].quantity, 4)
  assert.deepEqual(result.stopIds, [])
})
