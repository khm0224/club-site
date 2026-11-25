import { VEHICLE_TYPES, vehicleLabel } from './format.js'

// 냉장·냉동은 서로 대체하지 않는다. 빈 차종은 해당 온도 안에서 차종 무관이다.
const TYPES_BY_TEMPERATURE = {
  AMBIENT: ['CARGO', 'BOX', 'WING_BODY'],
  CHILLED: ['REFRIGERATED', 'REFRIGERATED_WING_BODY'],
  FROZEN: ['FREEZER', 'FREEZER_WING_BODY'],
}
const WING_TYPES = ['WING_BODY', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY']
const BOX_TYPES = ['BOX', 'REFRIGERATED', 'FREEZER']
const ANY_LABEL = { CHILLED: '냉장 무관', FROZEN: '냉동 무관' }

export function requestVehicleLabel(type, temperature) {
  return type ? vehicleLabel(type) : ANY_LABEL[temperature] ?? '무관'
}

export function requestVehicleOptions(temperature) {
  const allowed = TYPES_BY_TEMPERATURE[temperature] ?? TYPES_BY_TEMPERATURE.AMBIENT
  return [
    { value: '', label: requestVehicleLabel(null, temperature) },
    ...allowed.map(value => VEHICLE_TYPES.find(type => type.value === value)),
  ]
}

// 온도를 바꿔도 탑차·윙바디 형태를 유지한다. 카고는 저온으로 바꾸면 무관으로 전환한다.
export function vehicleTypeForTemperature(type, temperature) {
  if (!type) return ''
  const allowed = TYPES_BY_TEMPERATURE[temperature]
  if (!allowed) return type
  if (allowed.includes(type)) return type
  if (WING_TYPES.includes(type)) return allowed.find(value => WING_TYPES.includes(value)) ?? ''
  if (BOX_TYPES.includes(type)) return allowed.find(value => BOX_TYPES.includes(value)) ?? ''
  return ''
}

export function matchesVehicleType(type, request) {
  const allowed = TYPES_BY_TEMPERATURE[request.cargoTemperature]
  // 상온은 기존 요청·DB의 허용 범위를 유지한다. 저온 차량 간 대체만 엄격하게 제한한다.
  if (allowed && request.cargoTemperature !== 'AMBIENT' && !allowed.includes(type)) return false
  const required = request.requiredVehicleType
  // 상온 탑차 요청의 기존 윙바디 대체 규칙만 유지한다.
  return !required || type === required || (required === 'BOX' && type === 'WING_BODY')
}

export function matchesVehicleConditions(vehicle, request) {
  if (!matchesVehicleType(vehicle.vehicleType ?? vehicle.type, request)) return false
  if (request.requiresLift && !vehicle.hasLift) return false
  return request.requiredTonnage == null || Number(vehicle.tonnage) >= Number(request.requiredTonnage)
}
