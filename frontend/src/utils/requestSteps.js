// 운송 요청 등록의 단계별 검사 · 요약 (순수 함수, React · DOM 없음)
// 문구는 등록 화면이 원래 쓰던 문구와 서버(ShipmentServiceImpl · CargoAllocation · DTO) 문구를 그대로 씁니다.
// ctx: 페이지가 넘기는 지금 값 { form, stopIds, cargoItems(전송 대상만), roundTrip, coordinates, now, distanceKm, distanceError,
//   vehicle(지금 고른 차량 구성 { count, tonnage, vehicleType }), optionName('추천안' | '직접 정한 안'), providedCount, providedRows, availability, providedSelection, providedSelectionKey }
// 오류 = { key, message }. key 는 화면 칸의 data-field 와 같음. message 가 '' 이면 칸 표시만 (문구는 옆 칸에 한 번)
import { PACKAGING_TYPES, PAYMENT_METHODS, TRIP_TYPES, num, temperatureLabel } from './format.js'
import { requestVehicleLabel, requestVehicleOptions, vehicleTypeForTemperature } from './vehicleConditions.js'
import { totalWeightKg, unloadPlan, vehicleAdvice } from './cargoPlan.js'
import { providedRegistrationError } from './providedVehicleSelection.js'
import { returnSettingsError } from './vehicleReturnSettings.js'

export const STEP_COUNT = 6
export const STEP_TITLES = ['어디서 어디로', '무엇을', '언제', '차량 구성', '기사 · 회사 차량', '확인 · 등록']
export const TITLE_MAX = 40
export const NOTES_MAX = 500
export const DETAIL_MAX = 255
export const CARGO_NAME_MAX = 150

const PHONE_RE = /^01\d-\d{4}-\d{4}$/
const INT_RE = /^\d+$/
const DECIMAL_RE = /^\d+(\.\d+)?$/
const MAX_INT = 2147483647
const time = (s) => (s ? new Date(s).getTime() : NaN)
const stopName = (ctx, id) => `경유지 ${ctx.stopIds.indexOf(id) + 1}`

// 담당자 이름 · 연락처: 문구는 처음 틀린 칸에 한 번, 다른 칸은 표시만
function contact(errors, form, prefix, message) {
  const badName = !form[prefix + 'ContactName']?.trim()
  const badPhone = !PHONE_RE.test(form[prefix + 'ContactPhone'] ?? '')
  if (badName) errors.push({ key: prefix + 'ContactName', message })
  if (badPhone) errors.push({ key: prefix + 'ContactPhone', message: badName ? '' : message })
}

function routeErrors(ctx, { submit }) {
  const { form } = ctx
  const errors = []
  const detail = (prefix) => {
    if ((form[prefix + 'DetailAddress'] ?? '').length > DETAIL_MAX) errors.push({ key: prefix + 'DetailAddress', message: `상세 주소는 ${DETAIL_MAX}자 이하로 입력해 주세요.` })
  }
  if (!form.pickupAddress) errors.push({ key: 'pickupAddress', message: '상차지 주소를 검색해서 선택해 주세요.' })
  detail('pickup')
  contact(errors, form, 'pickup', '상차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
  for (const id of ctx.stopIds) {
    const address = form[id + 'Address']
    const point = ctx.coordinates[address]
    if (!address || !form[id + 'Zonecode'] || !form[id + 'Sido'] || !form[id + 'Sigungu'] || !Number.isFinite(point?.lat) || !Number.isFinite(point?.lng)) {
      errors.push({ key: id + 'Address', message: `${stopName(ctx, id)}의 주소와 좌표를 확인해 주세요. 주소를 검색해서 선택해 주세요.` })
    }
    detail(id)
    contact(errors, form, id, `${stopName(ctx, id)} 담당자 이름과 연락처 11자리를 입력해 주세요.`)
  }
  if (!form.deliveryAddress) errors.push({ key: 'deliveryAddress', message: '하차지 주소를 검색해서 선택해 주세요.' })
  detail('delivery')
  contact(errors, form, 'delivery', '최종 하차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
  if (ctx.distanceError) errors.push({ key: 'distance', message: ctx.distanceError })
  else if (submit && !(ctx.distanceKm > 0)) errors.push({ key: 'distance', message: '주소를 선택하고 도로 거리 조회가 완료될 때까지 기다려 주세요.' })
  return errors
}

/** 무게 문자열 검사 (서버 @DecimalMin("0.01") @Digits(integer = 8, fraction = 2)) */
export function weightError(value) {
  const s = String(value ?? '').trim()
  if (!s) return '총 무게를 입력해 주세요.'
  if (!DECIMAL_RE.test(s)) return '총 무게는 숫자로 입력해 주세요.'
  const [whole, fraction = ''] = s.split('.')
  if (fraction.length > 2) return '총 무게는 소수점 둘째 자리까지 입력해 주세요.'
  if (whole.replace(/^0+/, '').length > 8) return '총 무게는 99,999,999.99kg 이하로 입력해 주세요.'
  if (Number(s) < 0.01) return '총 무게는 0.01kg 이상으로 입력해 주세요.'
  return ''
}

/** 수량 문자열 검사 (서버 @Positive Integer, 소수 불가) */
export function quantityError(value) {
  const s = String(value ?? '').trim()
  if (!s) return '수량을 입력해 주세요.'
  if (!INT_RE.test(s) || Number(s) < 1) return '수량은 1 이상의 정수로 입력해 주세요.'
  if (Number(s) > MAX_INT) return '전체 화물 수량 또는 무게가 저장 한도를 초과합니다.'
  return ''
}

function cargoErrors(ctx) {
  const { form, cargoItems, stopIds, roundTrip } = ctx
  const errors = []
  if (form.cargoType === 'OTHER' && !form.cargoDescription.trim()) errors.push({ key: 'cargoDescription', message: '품목이 기타인 경우 화물 설명을 입력해 주세요.' })
  if (!form.cargoTemperature) errors.push({ key: 'cargoTemperature', message: '운송 온도를 선택해 주세요.' })
  if (!cargoItems.length) errors.push({ key: 'cargo', message: '화물명, 포장 형태와 운송 온도를 입력해 주세요.' })
  const unit = cargoItems.find((item) => item.packaging)?.packaging
  for (const item of cargoItems) {
    const key = `cargo.${item.id}`
    if (!item.name.trim()) errors.push({ key: key + '.name', message: '화물명을 입력해 주세요.' })
    else if (item.name.trim().length > CARGO_NAME_MAX) errors.push({ key: key + '.name', message: `화물명은 ${CARGO_NAME_MAX}자 이하로 입력해 주세요.` })
    if (!item.packaging) errors.push({ key: key + '.packaging', message: '포장 형태를 선택해 주세요.' })
    else if (item.packaging !== unit) errors.push({ key: key + '.packaging', message: '한 운송 요청의 포장 단위는 같아야 합니다.' })
    const quantity = quantityError(item.quantity)
    if (quantity) errors.push({ key: key + '.quantity', message: quantity })
    const weight = weightError(item.weight)
    if (weight) errors.push({ key: key + '.weight', message: weight })
    // 경유지 하차 수량: 0 ~ 남은 수량 정수 (입력 때 이미 잘라 두지만 불러온 값까지 확인)
    if (!quantity && !(roundTrip && item.returnsToOrigin)) {
      let remaining = Number(item.quantity)
      for (const id of stopIds.slice(stopIds.indexOf(item.from) + 1)) {
        const value = item.unloads?.[id] ?? 0
        if (!Number.isInteger(value) || value < 0 || value > remaining) {
          errors.push({ key: `${key}.unload.${id}`, message: `내릴 수량은 0부터 ${num(remaining)}까지 정수로 입력해 주세요.` })
          break
        }
        remaining -= value
      }
    }
  }
  const totalQuantity = cargoItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  if (totalQuantity > MAX_INT || totalWeightKg(cargoItems) > 99999999.99) errors.push({ key: 'cargo', message: '전체 화물 수량 또는 무게가 저장 한도를 초과합니다.' })
  // 경유지마다 싣거나 내리는 화물이 있어야 함 (원래 등록 때 검사)
  for (const id of stopIds) {
    const loads = cargoItems.some((item) => item.from === id)
    const unloads = cargoItems.some((item) => item.name.trim() && unloadPlan(item, stopIds, { roundTrip }).some((visit) => visit.id === id && visit.quantity > 0))
    if (!loads && !unloads) errors.push({ key: `stopWork.${id}`, message: `${stopName(ctx, id)}에서 싣거나 내릴 화물을 지정해 주세요.` })
  }
  return errors
}

function scheduleErrors(ctx) {
  const { form, now, stopIds } = ctx
  const errors = []
  const pickup = time(form.pickupAt)
  const due = time(form.deliveryDueAt)
  const deliveryValue = form.deliveryAt || ctx.timing?.data?.delivery?.value
  const delivery = time(deliveryValue)
  if (ctx.timing) {
    if (!ctx.timing.data) errors.push({ key: 'deliveryAt', message: ctx.timing.error || '상차 시각과 경로를 확인하고 예상 시간 계산을 기다려 주세요.' })
    const minimum = ctx.timing.data?.delivery?.minimumAt
    if (form.deliveryAt && minimum && delivery < time(minimum)) errors.push({ key: 'deliveryAt', message: `자동 계산 시각 ${minimum.replace('T', ' ').slice(0, 16)} 이전으로 지정할 수 없어요.` })
  }
  if (form.deliveryAt && (!Number.isFinite(delivery) || delivery < pickup || (form.deliveryDueAt && delivery > due)))
    errors.push({ key: 'deliveryAt', message: '예상 하차 시각은 상차 이후, 도착·복귀 기한 이내로 입력해 주세요.' })
  if (!form.pickupAt) errors.push({ key: 'pickupAt', message: '상차 희망 시각을 입력해 주세요.' })
  // 서버(DB chk_shipment_pickup_lead)와 같은 기준
  else if (pickup < now + 3600000) errors.push({ key: 'pickupAt', message: '상차 희망 시각은 지금부터 1시간 이후로 골라 주세요.' })
  if (form.pickupAt && form.deliveryDueAt && due < pickup) errors.push({ key: 'deliveryDueAt', message: '도착 희망 시각은 상차 희망 시각 이후여야 합니다.' })
  let previous = pickup
  for (const [index, id] of stopIds.entries()) {
    const key = id + 'ScheduledAt'
    const auto = ctx.timing?.data?.stops[index]
    const value = form[key] || auto?.value
    const at = time(value)
    if (form[key] && auto?.minimumAt && at < time(auto.minimumAt)) errors.push({ key, message: `자동 계산 시각 ${auto.minimumAt.replace('T', ' ').slice(0, 16)} 이전으로 지정할 수 없어요.` })
    else if (!value) errors.push({ key, message: '경유 예정 시각을 입력해 주세요.' })
    else if (Number.isFinite(previous) && !(at > previous)) errors.push({ key, message: '경유지 예정 시각은 직전 지점의 시각보다 늦어야 합니다.' })
    else if ((Number.isFinite(due) && at > due) || (form.deliveryAt && at > delivery)) errors.push({ key, message: '경유지 예정 시각은 최종 도착 예정 시각이나 기한을 넘을 수 없습니다.' })
    if (value) previous = at
  }
  if (ctx.timing?.data && form.deliveryDueAt && delivery > due) errors.push({ key: 'deliveryDueAt', message: '복귀 기한은 예상 하차 시각 이후로 입력해 주세요.' })
  return errors
}

// ── 차량 구성 (4단계): 추천안 · 직접 정한 안 ──
// option = { count, tonnage, vehicleType } (tonnage 는 TONNAGES 의 문자열, vehicleType '' = 무관)

/** 이 차량 구성으로 실을 수 없는 이유 (등록 화면이 원래 쓰던 문구). 없으면 [] */
export function vehicleOptionErrors(option, { cargoItems, stopIds, roundTrip, temperature }) {
  const errors = []
  if (temperature && !requestVehicleOptions(temperature).some(type => type.value === (option.vehicleType || ''))) {
    errors.push({ key: 'requiredVehicleType', message: '운송 온도에 맞는 차종을 선택해 주세요.' })
  }
  const totalQuantity = cargoItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  if (option.count > totalQuantity) errors.push({ key: 'vehicleCount', message: '모집 기사 수는 전체 포장 수량을 넘을 수 없어요.' })
  // 1대가 실어야 하는 최대 무게가 고른 톤수를 넘음 (서버도 "최대 동시 적재량이 요청 차량의 적재 한도를 초과합니다.")
  const advice = vehicleAdvice(cargoItems, stopIds, option.count, temperature, { roundTrip })
  if (advice !== null && advice.kg > Number(option.tonnage) * 1000) {
    errors.push({ key: 'requiredTonnage', message: `선택한 ${option.tonnage}톤으로는 실을 수 없어요.${advice.kind === 'tonnage' ? ` ${advice.tonnage}톤 이상을 골라 주세요.` : ''}` })
  }
  return errors
}

/**
 * 추천안: 1대 기준 추천(vehicleAdvice(…, 1, …)) → tonnage = 1대 · 그 톤수, split = 나눈 대수 · 그 톤수.
 * 차종은 온도에 맞추고 고른 탑차·윙바디 형태는 유지한다. 저온에서 형태 미지정이면 탑차를 추천한다.
 * 25톤으로도 안 되면(unsplittable · 25톤 초과) · 화물 없음 → null
 */
export function recommendedOption(advice, mineType = '') {
  if (!advice || (advice.kind !== 'tonnage' && advice.kind !== 'split')) return null
  const temperature = { REFRIGERATED: 'CHILLED', FREEZER: 'FROZEN' }[advice.vehicleType] ?? 'AMBIENT'
  const vehicleType = vehicleTypeForTemperature(mineType, temperature) || advice.vehicleType || ''
  return { count: advice.kind === 'split' ? advice.count : 1, tonnage: advice.tonnage, vehicleType }
}

/** 두 차량 구성이 같은 견적 조건인지 (대수 · 톤수 · 차종) */
export function sameOption(a, b) {
  return !!a && !!b && Number(a.count) === Number(b.count) && String(a.tonnage) === String(b.tonnage) && (a.vehicleType || '') === (b.vehicleType || '')
}

/** 카드의 운송비 차이 한 줄. 정말 적을 때만 "…이 n원 적어요", 많으면 "n원 많아요", 같으면 "운송비가 같아요". 한쪽 금액이 없으면 '' */
export function priceDiffText(selfTotal, otherTotal, selfName) {
  if (selfTotal == null || otherTotal == null) return ''
  const gap = Math.abs(selfTotal - otherTotal).toLocaleString('ko-KR')
  if (selfTotal < otherTotal) return `${selfName}이 ${gap}원 적어요`
  if (selfTotal > otherTotal) return `${gap}원 많아요`
  return '운송비가 같아요'
}

/** "추천안 · 1대 · 3.5톤 · 냉장탑차" */
export function optionSummary(name, option, temperature) {
  return [name, `${option.count}대`, `${option.tonnage}톤`, requestVehicleLabel(option.vehicleType, temperature)].join(' · ')
}

// 4단계 검사는 지금 고른 안(ctx.vehicle) 기준. 직접 정한 안이 틀려도 추천안을 골랐으면 막지 않음
function vehicleErrors(ctx) {
  return vehicleOptionErrors(ctx.vehicle, { cargoItems: ctx.cargoItems, stopIds: ctx.stopIds, roundTrip: ctx.roundTrip, temperature: ctx.form.cargoTemperature })
}

function providedErrors(ctx) {
  const message = providedRegistrationError(ctx.providedCount, ctx.providedRows, ctx.availability, ctx.providedSelection, ctx.providedSelectionKey)
  if (message) return [{ key: 'provided', message }]
  const returns = ctx.returnEstimates ? returnSettingsError(ctx.providedRows, ctx.form.pickupAddress, ctx.returnEstimates) : ''
  return returns ? [{ key: 'provided', message: returns }] : []
}

function confirmErrors(ctx) {
  const { form } = ctx
  const errors = []
  if ((form.title ?? '').length > TITLE_MAX) errors.push({ key: 'title', message: `이 건 이름은 ${TITLE_MAX}자 이하로 입력해 주세요.` })
  if (!form.paymentMethod) errors.push({ key: 'paymentMethod', message: '결제 방식을 선택해 주세요.' })
  if (!form.excludedCargoConfirmed) errors.push({ key: 'excludedCargoConfirmed', message: '제외 화물 안내를 확인하고 동의해 주세요.' })
  if (form.notes.length > NOTES_MAX) errors.push({ key: 'notes', message: `요청 사항은 ${NOTES_MAX}자 이하로 입력해 주세요.` })
  return errors
}

const CHECKS = [routeErrors, cargoErrors, scheduleErrors, vehicleErrors, providedErrors, confirmErrors]

/** n 단계(1~6)의 오류 목록. submit: 등록 때만 보는 것(거리 조회가 아직 안 끝남)까지 */
export function validateStep(n, ctx, { submit = false } = {}) {
  return CHECKS[n - 1](ctx, { submit })
}

const pad = (n) => String(n).padStart(2, '0')
/** 11/24(화) 09:00 */
export function shortDateTime(s) {
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const area = (form, prefix) => [form[prefix + 'Sido'], form[prefix + 'Sigungu']].filter(Boolean).join(' ') || form[prefix + 'Address'] || '주소 미입력'
const labelIn = (list, value) => list.find((option) => option.value === value)?.label ?? ''

/** 접힌 단계의 한 줄 요약. ctx 에 summary 용 값(providedCount · availability · vehicleCount · sharedLoad · urgent) 포함 */
export function stepSummary(n, ctx) {
  const { form } = ctx
  if (n === 1) {
    const points = [area(form, 'pickup'), ...ctx.stopIds.map((_, i) => `경유 ${i + 1}`), area(form, 'delivery')]
    return [points.join(' → '), ctx.distanceKm > 0 ? `약 ${ctx.distanceKm.toFixed(1)} km` : null, labelIn(TRIP_TYPES, ctx.roundTrip ? 'ROUND_TRIP' : 'ONE_WAY')].filter(Boolean).join(' · ')
  }
  if (n === 2) {
    const items = ctx.cargoItems
    const first = items.find((item) => item.name.trim())
    const quantity = items.reduce((sum, item) => sum + (Number(item.quantity) > 0 ? Number(item.quantity) : 0), 0)
    const packaging = labelIn(PACKAGING_TYPES, items.find((item) => item.packaging)?.packaging)
    return [
      first ? `${first.name.trim()}${items.length > 1 ? ` 외 ${items.length - 1}건` : ''}` : '화물 미입력',
      quantity ? `${packaging ? packaging + ' ' : ''}${num(quantity)}개` : null,
      totalWeightKg(items) ? `${num(totalWeightKg(items))} kg` : null,
      form.cargoTemperature ? temperatureLabel(form.cargoTemperature) : null,
    ].filter(Boolean).join(' · ')
  }
  if (n === 3) {
    return [
      form.pickupAt ? `상차 ${shortDateTime(form.pickupAt)}` : '상차 시각 미입력',
      form.deliveryAt ? `예상 하차 ${shortDateTime(form.deliveryAt)} (직접 지정)` : ctx.timing?.data?.delivery?.value ? `예상 하차 ${shortDateTime(ctx.timing.data.delivery.value)} (자동)` : '예상 하차 자동 계산',
      ...ctx.stopIds.map((id, i) => { const at = form[id + 'ScheduledAt'] || ctx.timing?.data?.stops[i]?.value; return at ? `경유 ${i + 1} ${shortDateTime(at)}${form[id + 'ScheduledAt'] ? '' : ' (자동)'}` : null }),
      form.deliveryDueAt ? `${ctx.roundTrip ? '복귀' : '도착'} 기한 ${shortDateTime(form.deliveryDueAt)}` : null,
      ctx.urgent ? '긴급' : null,
    ].filter(Boolean).join(' · ')
  }
  if (n === 4) {
    return [optionSummary(ctx.optionName, ctx.vehicle, form.cargoTemperature), ctx.sharedLoad ? '다른 화물과 함께 운송 허용' : null].filter(Boolean).join(' · ')
  }
  if (n === 5) {
    if (!ctx.providedCount) return ctx.availability && !ctx.availability.error && ctx.availability.count === 0 ? '쓸 수 있는 회사 차량 없음 · 모두 기사 차량 이용' : '모두 기사 차량 이용'
    const rest = ctx.vehicle.count - ctx.providedCount
    return `회사 차량 ${ctx.providedCount}대 제공${rest ? ` · ${rest}대 기사 차량 이용` : ''}`
  }
  return [
    form.title?.trim() ? `“${form.title.trim()}”` : null,
    form.paymentMethod ? labelIn(PAYMENT_METHODS, form.paymentMethod) : '결제 방식 미선택',
    form.excludedCargoConfirmed ? '제외 화물 동의함' : '제외 화물 동의 전',
  ].filter(Boolean).join(' · ')
}

// 서버 오류 문구 → 보일 곳. 견적 · 경로 충돌은 견적 상태 줄, 차량 예약 충돌은 5단계(+ 사용 가능 차량 다시 조회), 모르는 문구는 null(맨 위)
const QUOTE_ERRORS = ['조건이 변경됐어요', '견적이 만료됐거나 서버가 재시작됐어요', '차량 계획이 변경됐어요']
const RESERVATION_ERRORS = ['다른 운송에서 예약한 차량입니다', '선택 차량의 예약 일정이 겹칩니다', '조건과 일정에 맞는 회사 차량이 부족합니다', '선택 차량의 승인·운행 상태·온도·차종·적재 한도']
const STEP_ERRORS = [
  [1, ['주소 검색으로 주소를 선택', '추가 경유지는 최대', '거리를 입력', '거리를 확인']],
  [2, ['포장 단위는 같아야', '화물의 상차 지점이 경로에 없습니다', '저장 한도를 초과', '왕복 운송은 화물별', '품목을 선택', '온도를 선택', '화물 무게를 확인', '포장 형태와 수량']],
  [3, ['상차 희망 시각', '도착 희망 시각', '경유지 예정 시각', '납품 예정 시각', '예상 하차 시각']],
  [4, ['최대 동시 적재량이 요청 차량의 적재 한도를 초과', '모집 기사 수', '모집할 수 있는 기사 수', '필요 톤수', '운송 온도에 맞는 차종']],
  [6, ['결제 방식', '요청 사항은', '공고 제목은']],
]
export function serverErrorStep(message = '') {
  if (QUOTE_ERRORS.some((part) => message.includes(part))) return { kind: 'quote' }
  if (['반납 기한', '인수·반납 주소', '인수·반납 조건'].some(part => message.includes(part))) return { kind: 'step', step: 5 }
  if (RESERVATION_ERRORS.some((part) => message.includes(part))) return { kind: 'step', step: 5, recheckVehicles: true }
  const hit = STEP_ERRORS.find(([, parts]) => parts.some((part) => message.includes(part)))
  return hit ? { kind: 'step', step: hit[0] } : null
}
