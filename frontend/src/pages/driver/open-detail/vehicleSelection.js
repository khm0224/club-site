export const usageLabel = (usage) => usage === 'COMPANY_PROVIDED' ? '회사 제공 차량'
  : usage === 'DRIVER_PROVIDED' ? '본인 차량' : '이용 차량'

export function vehicleChoiceOf(data, requestedUsage) {
  const options = data?.vehicleOptions ?? []
  const usage = data?.myApplication?.vehicleUsageType ?? requestedUsage
  return options.find(o => o.vehicleUsageType === usage)
    ?? options.find(o => o.eligibility?.canApply)
    ?? options.find(o => o.eligibility?.hasSuitableVehicle)
    ?? options[0] ?? null
}
