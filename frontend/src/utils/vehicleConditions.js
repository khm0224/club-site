import { VEHICLE_TYPES, vehicleLabel } from './format.js'

// 요청 선택지는 전용 온도/형태로 유지한다. 실제 겸용 차량만 냉장·냉동 양쪽에 허용한다.
const TYPES_BY_TEMPERATURE = {
  AMBIENT: ['CARGO', 'BOX', 'WING_BODY'],
  CHILLED: ['REFRIGERATED', 'REFRIGERATED_WING_BODY'],
  FROZEN: ['FREEZER', 'FREEZER_WING_BODY'],
}
const WING_TYPES = ['WING_BODY', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY', 'DUAL_TEMP_WING_BODY']
const BOX_TYPES = ['BOX', 'REFRIGERATED', 'FREEZER', 'DUAL_TEMP_BOX']
const DUAL_TYPES = ['DUAL_TEMP_BOX', 'DUAL_TEMP_WING_BODY']
const ANY_LABEL = { CHILLED: '냉장 무관', FROZEN: '냉동 무관' }

export const VEHICLE_BODY_TYPES = VEHICLE_TYPES.filter(type => TYPES_BY_TEMPERATURE.AMBIENT.includes(type.value))
export const VEHICLE_TEMPERATURE_MODES = [
  { value: 'AMBIENT', label: '상온 전용' },
  { value: 'CHILLED', label: '냉장 전용' },
  { value: 'FROZEN', label: '냉동 전용' },
  { value: 'DUAL', label: '냉장·냉동 조절 가능' },
]
const REGISTRATION_TYPES = {
  CARGO: { AMBIENT: 'CARGO' },
  BOX: { AMBIENT: 'BOX', CHILLED: 'REFRIGERATED', FROZEN: 'FREEZER', DUAL: 'DUAL_TEMP_BOX' },
  WING_BODY: { AMBIENT: 'WING_BODY', CHILLED: 'REFRIGERATED_WING_BODY', FROZEN: 'FREEZER_WING_BODY', DUAL: 'DUAL_TEMP_WING_BODY' },
}

export function vehicleRegistrationSpec(type) {
  for (const [body, modes] of Object.entries(REGISTRATION_TYPES)) {
    const temperature = Object.keys(modes).find(mode => modes[mode] === type)
    if (temperature) return { body, temperature }
  }
  return { body: 'CARGO', temperature: 'AMBIENT' }
}

export function vehicleTemperatureOptions(body) {
  return VEHICLE_TEMPERATURE_MODES.filter(mode => REGISTRATION_TYPES[body]?.[mode.value])
}

export function registrationVehicleType(body, temperature) {
  return REGISTRATION_TYPES[body]?.[temperature] ?? REGISTRATION_TYPES[body]?.AMBIENT ?? 'CARGO'
}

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
  if (allowed && request.cargoTemperature !== 'AMBIENT' && !allowed.includes(type) && !DUAL_TYPES.includes(type)) return false
  const required = request.requiredVehicleType
  // 상온 탑차 요청의 기존 윙바디 대체 규칙만 유지한다.
  return !required || type === required || (required === 'BOX' && type === 'WING_BODY')
    || (['REFRIGERATED', 'FREEZER'].includes(required) && type === 'DUAL_TEMP_BOX')
    || (['REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY'].includes(required) && type === 'DUAL_TEMP_WING_BODY')
}

export function matchesVehicleConditions(vehicle, request) {
  if (!matchesVehicleType(vehicle.vehicleType ?? vehicle.type, request)) return false
  if (request.requiresLift && !vehicle.hasLift) return false
  return request.requiredTonnage == null || Number(vehicle.tonnage) >= Number(request.requiredTonnage)
}
