// 등록 화면의 화물 계획 계산 (순수 함수, React · DOM 없음)
// 서버 ShipmentServiceImpl.planCargo · summarizeCargo 와 같은 결과를 내도록 맞춥니다.

/**
 * 화물 1건을 어느 지점에서 몇 개 내리는지.
 * 실은 지점(item.from) 뒤의 경유지마다 입력한 수량(item.unloads[stopId])을 남은 수량 안에서 빼고, 나머지는 최종 하차지.
 * → [{ id: stopId | 'delivery', available, quantity }]
 */
export function unloadPlan(item, stops) {
  let remaining = Math.max(0, Math.floor(Number(item.quantity) || 0))
  const eligible = stops.slice(stops.indexOf(item.from) + 1)
  const visits = eligible.map((id) => {
    const available = remaining
    const quantity = Math.min(available, item.unloads?.[id] ?? 0)
    remaining -= quantity
    return { id, available, quantity }
  })
  return [...visits, { id: 'delivery', available: remaining, quantity: remaining }]
}

// 무게는 0.01kg 단위 정수로 더하고 빼서 소수 오차가 쌓이지 않게 합니다.
const toCents = (kg) => Math.round((Number(kg) || 0) * 100)

/**
 * 지점별로 내리는 것 · 싣는 것 · 이 지점을 떠날 때 실린 무게.
 * - 수량 > 0 이고 무게 > 0 인 화물만 계산 (이름은 없어도 됨)
 * - 나눠 내리는 무게는 서버 planCargo 와 같은 누적 차이 방식:
 *   누적 = round(무게 × 지금까지 내린 수량 ÷ 수량, 소수 2자리), 이번 무게 = 누적 − 직전 누적, 최종 하차지는 남은 무게 전부
 * - 지점마다 하차를 먼저 빼고 그다음 상차를 더함. 최종 하차지의 onboardKg 는 null
 * → [{ id: 'pickup' | stopId | 'delivery', unloads: [...], loads: [...], onboardKg }]
 *   unloads · loads 항목: { itemId, name, packaging, quantity, weightKg }
 */
export function pointSummary(cargoItems, stopIds) {
  const points = ['pickup', ...stopIds, 'delivery'].map((id) => ({ id, unloads: [], loads: [], cents: { unload: 0, load: 0 } }))
  const byId = Object.fromEntries(points.map((point) => [point.id, point]))

  for (const item of cargoItems) {
    const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0))
    const weightCents = toCents(item.weight)
    const loadPoint = byId[item.from]
    if (quantity <= 0 || weightCents <= 0 || !loadPoint || item.from === 'delivery') continue
    const base = { itemId: item.id, name: item.name.trim(), packaging: item.packaging }

    loadPoint.loads.push({ ...base, quantity, weightKg: weightCents / 100 })
    loadPoint.cents.load += weightCents

    let allocated = 0
    let allocatedCents = 0
    for (const visit of unloadPlan(item, stopIds)) {
      if (visit.quantity <= 0) continue
      let cents
      if (visit.id === 'delivery') {
        cents = weightCents - allocatedCents
      } else {
        allocated += visit.quantity
        const cumulative = Math.round(weightCents * allocated / quantity)
        cents = cumulative - allocatedCents
        allocatedCents = cumulative
      }
      byId[visit.id].unloads.push({ ...base, quantity: visit.quantity, weightKg: cents / 100 })
      byId[visit.id].cents.unload += cents
    }
  }

  let onboard = 0
  return points.map(({ id, unloads, loads, cents }) => {
    if (id === 'delivery') return { id, unloads, loads, onboardKg: null }
    onboard = onboard - cents.unload + cents.load
    return { id, unloads, loads, onboardKg: onboard / 100 }
  })
}

/** 트럭에 동시에 실려 있는 무게의 최댓값 (계산할 화물이 없으면 0) */
export function maxOnboardKg(cargoItems, stopIds) {
  return Math.max(0, ...pointSummary(cargoItems, stopIds).map((point) => point.onboardKg ?? 0))
}

/** 모든 화물 무게 합 (kg) */
export function totalWeightKg(cargoItems) {
  return cargoItems.reduce((sum, item) => sum + toCents(item.weight), 0) / 100
}
