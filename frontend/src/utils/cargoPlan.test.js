import { test } from 'node:test'
import assert from 'node:assert/strict'
import { perVehicleMaxKg, vehicleAdvice } from './cargoPlan.js'
const item = (id, from, quantity, weight, extra = {}) => ({ id, from, name: id, quantity, weight, ...extra })
test('경유지 하차 수량을 나눈 뒤 최대 동시 적재량을 계산한다', () => {
  const cargo = [item('a', 'pickup', 50, 50000, { unloads: { stop1: 20 } })]
  assert.equal(perVehicleMaxKg(cargo, ['stop1'], 2), 25000)
  assert.equal(vehicleAdvice(cargo, ['stop1'], 1, 'AMBIENT').count, 2)
})
test('왕복 납품과 회수 무게를 합치지 않고 구간별 한도를 계산한다', () => {
  const cargo = [item('out', 'pickup', 4, 40000), item('back', 'delivery', 4, 48000, { returnsToOrigin: true })]
  assert.equal(perVehicleMaxKg(cargo, [], 2, { roundTrip: true }), 24000)
  assert.equal(vehicleAdvice(cargo, [], 1, 'AMBIENT', { roundTrip: true }).count, 2)
})
test('포장 한 개의 무게가 25톤을 넘으면 분할 추천하지 않는다', () => {
  assert.equal(vehicleAdvice([item('large', 'pickup', 1, 30000)], ['stop1'], 1, 'AMBIENT').kind, 'unsplittable')
})
