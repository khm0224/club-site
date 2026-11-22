import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFER_VEHICLE, providedRowsForCount, setProvidedVehicle, providedRowsError, providedRegistrationError } from '../src/utils/providedVehicleSelection.js'

const plans = [{ vehicleNumber: 1 }, { vehicleNumber: 2 }]
const vehicles = [{ id: 8, plate: '강원12바0110', selectable: true }]
const availability = { count: 2 }
const choose = () => setProvidedVehicle([{ vehicleNumber: 2, vehicleId: null,
  deferVehicleSelection: false, vehicleProvisionType: 'COMPANY_PROVIDED' }], 0, 'vehicleId', '8', vehicles)

test('adding provided vehicles preserves the selected plate and requires a choice for the new row', () => {
  const rows = providedRowsForCount(choose(), 2)
  assert.equal(rows[0].vehicleId, 8)
  assert.equal(rows[0].plate, '강원12바0110')
  assert.equal(rows[1].vehicleId, null)
  assert.equal(rows[1].deferVehicleSelection, false)
})
test('a changed quote or schedule retains the selected ID but blocks submission until reconfirmed', () => {
  const rows = choose()
  const selection = { key: 'old-conditions', rows, error: '' }
  assert.match(providedRegistrationError(1, rows, availability, selection, 'new-conditions'), /다시 확인/)
  assert.equal(rows[0].vehicleId, 8)
  const reconfirmed = { ...selection, key: 'new-conditions', error: providedRowsError(rows, plans, vehicles) }
  assert.equal(providedRegistrationError(1, rows, availability, reconfirmed, 'new-conditions'), '')
})
test('changing the plan or policy does not discard an existing vehicle ID', () => {
  const changedPlan = setProvidedVehicle(choose(), 0, 'vehicleNumber', '1', vehicles)
  const changedPolicy = setProvidedVehicle(changedPlan, 0, 'vehicleProvisionType', 'OPTIONAL', vehicles)
  assert.equal(changedPolicy[0].vehicleId, 8)
  assert.equal(changedPolicy[0].vehicleNumber, 1)
  assert.equal(changedPolicy[0].vehicleProvisionType, 'OPTIONAL')
})
test('blank selection is rejected instead of silently becoming deferred', () => {
  const rows = setProvidedVehicle(choose(), 0, 'vehicleId', '', vehicles)
  assert.equal(rows[0].deferVehicleSelection, false)
  assert.match(providedRowsError(rows, plans, vehicles), /직접 선택/)
  assert.match(providedRegistrationError(1, rows, availability, { key: 'k', error: '' }, 'k'), /직접 선택/)
})
test('deferred registration requires an explicit choice and clears a previously selected car', () => {
  const rows = setProvidedVehicle(choose(), 0, 'vehicleId', DEFER_VEHICLE, vehicles)
  assert.equal(rows[0].vehicleId, null)
  assert.equal(rows[0].plate, undefined)
  assert.equal(rows[0].deferVehicleSelection, true)
  assert.equal(providedRowsError(rows, plans, vehicles), '')
})
test('choosing an actual vehicle after deferring restores its reservation intent', () => {
  const deferred = setProvidedVehicle(choose(), 0, 'vehicleId', DEFER_VEHICLE, vehicles)
  const rows = setProvidedVehicle(deferred, 0, 'vehicleId', '8', vehicles)
  assert.equal(rows[0].vehicleId, 8)
  assert.equal(rows[0].deferVehicleSelection, false)
})
test('availability loading, failure and insufficient stock cannot downgrade provided requests', () => {
  const rows = choose(), selection = { key: 'k', error: '' }
  assert.match(providedRegistrationError(1, rows, null, selection, 'k'), /확인 중/)
  assert.match(providedRegistrationError(1, rows, { count: 0, error: 'offline' }, selection, 'k'), /조회에 실패/)
  assert.match(providedRegistrationError(1, rows, { count: 0 }, selection, 'k'), /적어요/)
  assert.equal(rows[0].vehicleId, 8)
})
test('a retained vehicle that became unavailable is rejected on reconfirmation', () => {
  assert.match(providedRowsError(choose(), plans, [{ ...vehicles[0], selectable: false }]), /사용할 수 없어요/)
  assert.match(providedRowsError(choose(), plans, []), /사용할 수 없어요/)
})
test('zero provided vehicles intentionally sends no retained selection', () => {
  assert.deepEqual(providedRowsForCount(choose(), 0), [])
  assert.equal(providedRegistrationError(0, [], null, null, 'k'), '')
})
