import { test } from 'node:test'
import assert from 'node:assert/strict'
import { VEHICLE_TYPES } from './format.js'
import { matchesVehicleConditions, requestVehicleOptions, vehicleTypeForTemperature } from './vehicleConditions.js'
import { vehicleChoiceOf, vehicleOptionsOf } from '../pages/driver/open-detail/vehicleSelection.js'

test('온도별 요청 차종과 무관 이름을 제한한다', () => {
  for (const [temperature, labels] of [
    ['AMBIENT', ['무관', '카고', '탑차', '윙바디']],
    ['CHILLED', ['냉장 무관', '냉장탑차', '냉장 윙바디']],
    ['FROZEN', ['냉동 무관', '냉동탑차', '냉동 윙바디']],
  ]) {
    assert.deepEqual(requestVehicleOptions(temperature).map(type => type.label), labels)
  }
  assert.equal(VEHICLE_TYPES.length, 7)
})

test('온도 전환 시 차체 형태와 무관을 유지하고 카고는 저온 무관으로 전환한다', () => {
  for (const [ambient, chilled, frozen] of [
    ['BOX', 'REFRIGERATED', 'FREEZER'],
    ['WING_BODY', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY'],
  ]) {
    assert.equal(vehicleTypeForTemperature(ambient, 'CHILLED'), chilled)
    assert.equal(vehicleTypeForTemperature(chilled, 'FROZEN'), frozen)
    assert.equal(vehicleTypeForTemperature(frozen, 'AMBIENT'), ambient)
  }
  assert.equal(vehicleTypeForTemperature('CARGO', 'CHILLED'), '')
  assert.equal(vehicleTypeForTemperature('CARGO', 'FROZEN'), '')
  assert.equal(vehicleTypeForTemperature('', 'CHILLED'), '')
  assert.equal(vehicleTypeForTemperature(null, 'FROZEN'), '')
})

test('냉장·냉동 무관은 해당 온도의 두 차종만 허용한다', () => {
  for (const [cargoTemperature, allowed] of [
    ['CHILLED', ['REFRIGERATED', 'REFRIGERATED_WING_BODY']],
    ['FROZEN', ['FREEZER', 'FREEZER_WING_BODY']],
  ]) {
    for (const { value: vehicleType } of VEHICLE_TYPES) {
      const vehicle = { vehicleType, tonnage: 5 }
      const request = { cargoTemperature, requiredVehicleType: null, requiredTonnage: 5 }
      assert.equal(matchesVehicleConditions(vehicle, request), allowed.includes(vehicleType), `${cargoTemperature}: ${vehicleType}`)
      assert.equal(matchesVehicleConditions({ type: vehicleType, tonnage: 5 }, request), allowed.includes(vehicleType))
    }
  }
})

test('저온 차종 지정과 톤수·리프트도 검사한다', () => {
  const request = { cargoTemperature: 'CHILLED', requiredVehicleType: 'REFRIGERATED_WING_BODY', requiredTonnage: 5, requiresLift: true }
  assert.equal(matchesVehicleConditions({ type: 'REFRIGERATED_WING_BODY', tonnage: 5, hasLift: true }, request), true)
  assert.equal(matchesVehicleConditions({ type: 'REFRIGERATED', tonnage: 5, hasLift: true }, request), false)
  assert.equal(matchesVehicleConditions({ type: 'REFRIGERATED_WING_BODY', tonnage: 2.5, hasLift: true }, request), false)
  assert.equal(matchesVehicleConditions({ type: 'REFRIGERATED_WING_BODY', tonnage: 5, hasLift: false }, request), false)
  assert.equal(matchesVehicleConditions({ type: 'WING_BODY', tonnage: 5 }, { cargoTemperature: 'AMBIENT', requiredVehicleType: 'BOX' }), true)
})

test('지원 상세도 냉장 요청의 냉동 차량 선택을 차단하고 적합한 선택을 우선한다', () => {
  const option = (usage, type) => ({ vehicleUsageType: usage, vehicleType: type, eligibility: { hasSuitableVehicle: true, canApply: true } })
  const data = { cargoTemperature: 'CHILLED', requiredVehicleType: null, vehicleOptions: [
    option('DRIVER_PROVIDED', 'FREEZER'), option('COMPANY_PROVIDED', 'REFRIGERATED_WING_BODY'),
  ] }
  const options = vehicleOptionsOf(data)
  assert.equal(options[0].eligibility.canApply, false)
  assert.equal(options[0].eligibility.hasSuitableVehicle, false)
  assert.equal(vehicleChoiceOf(data).vehicleUsageType, 'COMPANY_PROVIDED')
  assert.equal(vehicleChoiceOf(data, 'DRIVER_PROVIDED').eligibility.canApply, false)
  assert.equal(data.vehicleOptions[0].eligibility.canApply, true)
})
