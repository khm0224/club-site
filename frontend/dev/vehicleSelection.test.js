import test from 'node:test'
import assert from 'node:assert/strict'
import { usageLabel, vehicleChoiceOf } from '../src/pages/driver/open-detail/vehicleSelection.js'

const company = { vehicleUsageType: 'COMPANY_PROVIDED', vehicleId: 12,
  eligibility: { hasSuitableVehicle: true, canApply: true } }
const own = { vehicleUsageType: 'DRIVER_PROVIDED', vehicleId: 34,
  eligibility: { hasSuitableVehicle: true, canApply: true } }
const data = { vehicleOptions: [company, own] }

test('company vehicles have a distinct label', () => {
  assert.equal(usageLabel(company.vehicleUsageType), '회사 제공 차량')
  assert.equal(usageLabel(own.vehicleUsageType), '본인 차량')
  assert.equal(usageLabel(null), '이용 차량')
})
test('optional requests honor the driver selection', () => {
  assert.equal(vehicleChoiceOf(data, 'DRIVER_PROVIDED').vehicleId, 34)
  assert.equal(vehicleChoiceOf(data, 'COMPANY_PROVIDED').vehicleId, 12)
})
test('an unavailable own vehicle option remains selectable to show its reason', () => {
  const unavailable = { ...own, vehicleId: null, eligibility: { hasSuitableVehicle: false, canApply: false } }
  const request = { vehicleOptions: [company, unavailable] }
  assert.equal(vehicleChoiceOf(request, null).vehicleUsageType, 'COMPANY_PROVIDED')
  assert.equal(vehicleChoiceOf(request, 'DRIVER_PROVIDED').vehicleId, null)
})
test('an unavailable company vehicle does not hide a usable own vehicle', () => {
  const unavailable = { ...company, vehicleId: null, eligibility: { hasSuitableVehicle: false, canApply: false } }
  assert.equal(vehicleChoiceOf({ vehicleOptions: [unavailable, own] }, null).vehicleId, 34)
})
test('turning driving off retains a suitable vehicle', () => {
  const stopped = { ...company, eligibility: { hasSuitableVehicle: true, canApply: false, drivable: false } }
  assert.equal(vehicleChoiceOf({ vehicleOptions: [stopped] }, null).vehicleId, 12)
})
test('a submitted application keeps its usage when the detail reloads', () => {
  const submitted = { ...data, myApplication: { vehicleUsageType: 'DRIVER_PROVIDED' } }
  assert.equal(vehicleChoiceOf(submitted, 'COMPANY_PROVIDED').vehicleId, 34)
})
test('mandatory company requests never substitute the requested own usage', () => {
  assert.equal(vehicleChoiceOf({ vehicleOptions: [company] }, 'DRIVER_PROVIDED').vehicleId, 12)
  assert.equal(vehicleChoiceOf(null, null), null)
})
