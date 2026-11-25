import { matchesVehicleType } from '../../../utils/vehicleConditions.js'

export const usageLabel = (usage) => usage === 'COMPANY_PROVIDED' ? '회사 제공 차량'
  : usage === 'DRIVER_PROVIDED' ? '본인 차량' : '이용 차량'

export function vehicleOptionsOf(data) {
  const options = data?.vehicleOptions ?? []
  // 이미 지원한 차량 정보는 당시 기록대로 표시한다.
  if (data?.myApplication) return options
  return options.map(option => !option.vehicleType || matchesVehicleType(option.vehicleType, data) ? option : {
    ...option,
    eligibility: {
      ...option.eligibility,
      hasSuitableVehicle: false,
      canApply: false,
      blockedReason: '운송 온도·차종 조건에 맞는 차량이 아닙니다.',
    },
  })
}

export function vehicleChoiceOf(data, requestedUsage) {
  const options = vehicleOptionsOf(data)
  const usage = data?.myApplication?.vehicleUsageType ?? requestedUsage
  return options.find(o => o.vehicleUsageType === usage)
    ?? options.find(o => o.eligibility?.canApply)
    ?? options.find(o => o.eligibility?.hasSuitableVehicle)
    ?? options[0] ?? null
}
