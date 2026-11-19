// 등록 화면의 화물 계획 계산 (순수 함수, React · DOM 없음)
// 서버 ShipmentServiceImpl.planCargo · summarizeCargo · distributeCargo 와 같은 결과를 내도록 맞춥니다.
import { TONNAGES } from './format.js'

// 가장 큰 차(25톤)가 실을 수 있는 무게 · 한 요청의 최대 모집 대수 (등록 화면 CountStepper 와 같음)
const MAX_TONNAGE_KG = Number(TONNAGES.at(-1)) * 1000
const MAX_VEHICLES = 100

/**
 * 화물 1건을 어느 지점에서 몇 개 내리는지.
 * 실은 지점(item.from) 뒤의 경유지마다 입력한 수량(item.unloads[stopId])을 남은 수량 안에서 빼고, 나머지는 최종 하차지.
 * → [{ id: stopId | 'delivery', available, quantity }]
 */
export function unloadPlan(item, stops, { roundTrip = false } = {}) {
  let remaining = Math.max(0, Math.floor(Number(item.quantity) || 0))
  if (roundTrip && item.returnsToOrigin) return [{ id: 'return', available: remaining, quantity: remaining }]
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
export function pointSummary(cargoItems, stopIds, options = {}) {
  const points = ['pickup', ...stopIds, 'delivery', ...(options.roundTrip ? ['return'] : [])].map((id) => ({ id, unloads: [], loads: [], cents: { unload: 0, load: 0 } }))
  const byId = Object.fromEntries(points.map((point) => [point.id, point]))

  for (const item of cargoItems) {
    const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0))
    const weightCents = toCents(item.weight)
    const loadPoint = byId[item.from]
    if (quantity <= 0 || weightCents <= 0 || !loadPoint || (item.from === 'delivery' && !options.roundTrip)) continue
    const base = { itemId: item.id, name: item.name.trim(), packaging: item.packaging }

    loadPoint.loads.push({ ...base, quantity, weightKg: weightCents / 100 })
    loadPoint.cents.load += weightCents

    let allocated = 0
    let allocatedCents = 0
    for (const visit of unloadPlan(item, stopIds, options)) {
      if (visit.quantity <= 0) continue
      let cents
      if (visit.id === 'delivery' || visit.id === 'return') {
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
    if (id === (options.roundTrip ? 'return' : 'delivery')) return { id, unloads, loads, onboardKg: null }
    onboard = onboard - cents.unload + cents.load
    return { id, unloads, loads, onboardKg: onboard / 100 }
  })
}

/** 트럭에 동시에 실려 있는 무게의 최댓값 (계산할 화물이 없으면 0) */
export function maxOnboardKg(cargoItems, stopIds, options = {}) {
  return Math.max(0, ...pointSummary(cargoItems, stopIds, options).map((point) => point.onboardKg ?? 0))
}

/** 모든 화물 무게 합 (kg) */
export function totalWeightKg(cargoItems) {
  return cargoItems.reduce((sum, item) => sum + toCents(item.weight), 0) / 100
}

const toQuantity = (value) => Math.max(0, Math.floor(Number(value) || 0))

/**
 * 직행 N대: 서버 distributeCargo 와 똑같이 나눈 차량별 { quantity, weightKg }.
 * 화물(= 직행이면 서버의 화물 줄 1개)마다 차량별 수량 = floor(수량 ÷ N) + (offset < 수량 % N ? 1 : 0),
 * 받는 차 = (next + offset) % N, 무게는 누적 차이 방식, 화물 하나를 끝내면 next = (next + 수량 % N) % N.
 * 수량 > 0 이고 무게 > 0 인 화물만 계산합니다.
 */
export function vehicleLoads(cargoItems, vehicleCount) {
  const count = Math.max(1, toQuantity(vehicleCount))
  const loads = Array.from({ length: count }, () => ({ quantity: 0, cents: 0 }))
  let next = 0
  for (const item of cargoItems) {
    const quantity = toQuantity(item.quantity)
    const weightCents = toCents(item.weight)
    if (quantity <= 0 || weightCents <= 0) continue
    let allocated = 0
    let allocatedCents = 0
    for (let offset = 0; offset < count; offset++) {
      const share = Math.floor(quantity / count) + (offset < quantity % count ? 1 : 0)
      if (share === 0) continue
      allocated += share
      const cumulative = Math.round(weightCents * allocated / quantity)
      const load = loads[(next + offset) % count]
      load.quantity += share
      load.cents += cumulative - allocatedCents
      allocatedCents = cumulative
    }
    next = (next + quantity % count) % count
  }
  return loads.map(({ quantity, cents }) => ({ quantity, weightKg: cents / 100 }))
}

/**
 * 1대가 실어야 하는 최대 무게(kg).
 * 경유·왕복을 포함해 서버와 같은 화물 줄 배분 후 차량별 최대 동시 적재량
 */
export function perVehicleMaxKg(cargoItems, stopIds, vehicleCount, options = {}) {
  if (!stopIds.length && !options.roundTrip) return Math.max(0, ...vehicleLoads(cargoItems, vehicleCount).map((load) => load.weightKg))
  const count = Math.max(1, toQuantity(vehicleCount))
  const ids = ['pickup', ...stopIds, 'delivery', ...(options.roundTrip ? ['return'] : [])]
  const changes = Array.from({ length: count }, () => Array(ids.length).fill(0))
  let next = 0
  for (const item of cargoItems) {
    const quantity = toQuantity(item.quantity)
    const cents = toCents(item.weight)
    const pickup = ids.indexOf(item.from)
    if (!quantity || cents <= 0 || pickup < 0) continue
    let unloaded = 0
    let unloadedCents = 0
    for (const visit of unloadPlan(item, stopIds, options)) {
      if (visit.quantity <= 0) continue
      unloaded += visit.quantity
      const cumulative = Math.round(cents * unloaded / quantity)
      const rowCents = cumulative - unloadedCents
      unloadedCents = cumulative
      let allocated = 0
      let allocatedCents = 0
      for (let offset = 0; offset < count; offset++) {
        const share = Math.floor(visit.quantity / count) + (offset < visit.quantity % count ? 1 : 0)
        if (!share) continue
        allocated += share
        const weight = Math.round(rowCents * allocated / visit.quantity)
        const delta = weight - allocatedCents
        allocatedCents = weight
        const vehicle = (next + offset) % count
        changes[vehicle][pickup] += delta
        changes[vehicle][ids.indexOf(visit.id)] -= delta
      }
      next = (next + visit.quantity % count) % count
    }
  }
  return Math.max(0, ...changes.map((deltas) => {
    let onboard = 0
    return Math.max(0, ...deltas.map((delta) => { onboard += delta; return onboard / 100 }))
  }))
}

/** TONNAGES 중 kg 을 실을 수 있는 가장 작은 톤수(문자열). 25톤으로도 안 되면 null */
export function recommendTonnage(kg) {
  return TONNAGES.find((ton) => kg <= Number(ton) * 1000) ?? null
}

/** 온도에 맞는 차종: 냉장 → 냉장탑차, 냉동 → 냉동탑차, 그 밖 null */
export function recommendVehicleType(temperature) {
  return { CHILLED: 'REFRIGERATED', FROZEN: 'FREEZER' }[temperature] ?? null
}

/** 무게만 보고 필요한 최소 대수 (25톤 차 기준) */
export function recommendCount(totalKg) {
  return Math.ceil(totalKg / MAX_TONNAGE_KG)
}

/**
 * 운송을 몇 대로 나눠야 차량별 최대 동시 적재량이 25톤 이하가 되는지: recommendCount 부터 1씩 올려 가장 작은 대수.
 * 전체 포장 수량 · 100대를 넘으면(한 포장이 25톤을 넘는 경우 등) null
 */
function recommendSplit(cargoItems, stopIds = [], options = {}) {
  const totalQuantity = cargoItems
    .filter((item) => toCents(item.weight) > 0)
    .reduce((sum, item) => sum + toQuantity(item.quantity), 0)
  const limit = Math.min(totalQuantity, MAX_VEHICLES)
  for (let count = Math.max(1, recommendCount(stopIds.length || options.roundTrip ? maxOnboardKg(cargoItems, stopIds, options) : totalWeightKg(cargoItems))); count <= limit; count++) {
    const kg = perVehicleMaxKg(cargoItems, stopIds, count, options)
    if (kg <= MAX_TONNAGE_KG) return { count, tonnage: recommendTonnage(kg) }
  }
  return null
}

/**
 * 3번 칸 추천 줄에 보일 내용 (design 4-4 표). 계산할 화물이 없으면 null
 * - tonnage: 추천 톤수(+ 온도에 맞는 차종)
 * - split: 1대분이 25톤 초과 → count 대로 나누면 tonnage 톤
 * - unsplittable: 몇 대로 나눠도 25톤 초과
 */
export function vehicleAdvice(cargoItems, stopIds, vehicleCount, temperature, options = {}) {
  const kg = perVehicleMaxKg(cargoItems, stopIds, vehicleCount, options)
  if (!(kg > 0)) return null
  const tonnage = recommendTonnage(kg)
  if (tonnage) return { kind: 'tonnage', kg, tonnage, vehicleType: recommendVehicleType(temperature) }
  const split = recommendSplit(cargoItems, stopIds, options)
  return split ? { kind: 'split', kg, ...split, vehicleType: recommendVehicleType(temperature) } : { kind: 'unsplittable', kg }
}
