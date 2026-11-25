import {
  areaShort, cargoTypeLabel, dayLabel, driveTime, handlingLabels, hourMinute, num, packagingCountUnit, paymentLabel, shortAddr, temperatureLabel, toMs,
} from '../../../utils/format'
import { requestVehicleLabel } from '../../../utils/vehicleConditions'

/*
 * 요청 찾기 줄 · 미리보기가 같이 쓰는 글자 만들기 (목록 응답 값만 씀)
 * 시안: Claude outputs/3차_계획서/시안/기사요청찾기_분할.html
 */

/** 시도 + 시군구 "경기 이천시". 서버 값이 비면 주소 앞 두 낱말 */
export const placeOf = (sido, sigungu, address) => (sido || sigungu ? areaShort(sido, sigungu) : shortAddr(address))
export const fromOf = (r) => placeOf(r.pickupSido, r.pickupSigungu, r.pickupAddress)
export const toOf = (r) => placeOf(r.deliverySido, r.deliverySigungu, r.deliveryAddress)

/** "오늘 14:00" · "11.21 (토) 08:00" */
export const dayTime = (s) => (s ? `${dayLabel(s).text} ${hourMinute(s)}` : null)
const sameDay = (a, b) => !!a && !!b && String(a).slice(0, 10) === String(b).slice(0, 10)

/** 시각 줄 조각: 상차 "오늘 14:00 상차" · 하차 기한 (상차와 같은 날이면 시각만) "19:00까지" · 거리 "75km" · 운행 "약 1시간 40분" */
export const whenParts = (r) => ({
  pickup: r.pickupAt ? `${dayTime(r.pickupAt)} 상차` : null,
  due: r.deliveryDueAt ? `${sameDay(r.pickupAt, r.deliveryDueAt) ? hourMinute(r.deliveryDueAt) : dayTime(r.deliveryDueAt)}까지` : null,
  km: r.distanceKm != null ? num(r.distanceKm, 'km') : null,
  drive: driveTime(r.distanceKm),
})

/** 상차가 3시간 안 (지나지 않음) — 지금까지 이 화면 카드(OrderCard)가 쓰던 규칙 그대로. now = 1분마다 바뀌는 시각 */
export const isSoon = (r, now) => {
  const t = toMs(r.pickupAt)
  const left = t == null ? null : t - now
  return left != null && left > 0 && left < 3 * 3600000
}

/** 저온 차종 무관도 온도 조건을 표시한다. 상온 무관은 기존처럼 톤수만 표시한다. */
export const vehicleText = (r) => [r.requiredVehicleType || ['CHILLED', 'FROZEN'].includes(r.cargoTemperature) ? requestVehicleLabel(r.requiredVehicleType, r.cargoTemperature) : null, r.requiredTonnage != null ? num(r.requiredTonnage, '톤') : null].filter(Boolean).join(' ') || '-'

/** 냉장 · 냉동 (상온은 표시 안 함) */
export const coldLabel = (r) => (r.cargoTemperature === 'CHILLED' || r.cargoTemperature === 'FROZEN' ? temperatureLabel(r.cargoTemperature) : null)

export const WAITING_LABEL = '오래 기다리는 중'

const provisionTags = r => r.vehicleProvisionType === 'COMPANY_PROVIDED'
  ? [{ label: '회사 차량 제공', tone: 'company' }]
  : r.vehicleProvisionType === 'DRIVER_PROVIDED' ? [{ label: '기사 차량 이용', tone: 'plain' }] : []

/*
 * waitingLong: 등록 후 오래(기본 24시간) 기사가 정해지지 않아 목록 위쪽으로 올라온 요청 → "오래 기다리는 중" (서버가 등록 시각으로 계산)
 * 휴대폰 한 줄은 넘치면 끝 태그부터 가려서, 차량 같은 정보 태그가 먼저 밀리지 않게 "오래 기다리는 중"은 차량 뒤에 둠 (줄 위치로 이미 위쪽에 올라와 있음)
 * 태그 줄 순서: 긴급 → 냉장/냉동 → 취급 주의(파손 · 쌓기 금지 · 습기) → 차량 → 리프트 → 경유 → 결제
 * tone: hot(긴급) · cold(냉장 · 냉동) · care(취급 주의) · veh(차량) · plain(나머지)
 */
export const tagsOf = (r) => [
  ...provisionTags(r),
  ...(r.urgent ? [{ label: '긴급', tone: 'hot' }] : []),
  ...(coldLabel(r) ? [{ label: coldLabel(r), tone: 'cold' }] : []),
  ...handlingLabels(r).map((label) => ({ label, tone: 'care' })),
  { label: vehicleText(r), tone: 'veh' },
  ...(r.waitingLong ? [{ label: WAITING_LABEL, tone: 'wait' }] : []),
  ...(r.requiresLift ? [{ label: '리프트', tone: 'plain' }] : []),
  ...(r.stopCount > 0 ? [{ label: `경유 ${num(r.stopCount)}곳`, tone: 'plain' }] : []),
  ...(r.paymentMethod ? [{ label: paymentLabel(r.paymentMethod), tone: 'plain' }] : []),
]

/** 휴대폰 한 줄 태그 순서 (상차 임박은 TagLine 이 맨 앞에): 긴급 → 냉장/냉동 → 취급 주의 → 차량 → 결제 → 리프트 → 경유 */
export const lineTagsOf = (r) => [
  ...provisionTags(r),
  ...(r.urgent ? [{ label: '긴급', tone: 'hot' }] : []),
  ...(coldLabel(r) ? [{ label: coldLabel(r), tone: 'cold' }] : []),
  ...handlingLabels(r).map((label) => ({ label, tone: 'care' })),
  { label: vehicleText(r), tone: 'veh' },
  ...(r.waitingLong ? [{ label: WAITING_LABEL, tone: 'wait' }] : []),
  ...(r.paymentMethod ? [{ label: paymentLabel(r.paymentMethod), tone: 'plain' }] : []),
  ...(r.requiresLift ? [{ label: '리프트', tone: 'plain' }] : []),
  ...(r.stopCount > 0 ? [{ label: `경유 ${num(r.stopCount)}곳`, tone: 'plain' }] : []),
]

/** 미리보기 태그 줄 순서: 차량 → 결제 → 취급 주의(긴급 · 냉장/냉동 · 파손 · 쌓기 금지 · 습기) → 리프트 → 경유 */
export const previewTagsOf = (r) => [
  ...provisionTags(r),
  { label: vehicleText(r), tone: 'veh' },
  ...(r.paymentMethod ? [{ label: paymentLabel(r.paymentMethod), tone: 'plain' }] : []),
  ...(r.urgent ? [{ label: '긴급', tone: 'hot' }] : []),
  ...(r.waitingLong ? [{ label: WAITING_LABEL, tone: 'wait' }] : []),
  ...(coldLabel(r) ? [{ label: coldLabel(r), tone: 'cold' }] : []),
  ...handlingLabels(r).map((label) => ({ label, tone: 'care' })),
  ...(r.requiresLift ? [{ label: '리프트', tone: 'plain' }] : []),
  ...(r.stopCount > 0 ? [{ label: `경유 ${num(r.stopCount)}곳`, tone: 'plain' }] : []),
]

/** 미리보기 화물 줄 "식품 · 농산물 · 팔레트 12개 · 4,200kg" + 굵게 보일 주의 낱말 */
export const cargoText = (r) => [
  r.cargoType ? cargoTypeLabel(r.cargoType) : null,
  r.cargoQuantity ? `${num(r.cargoQuantity)} ${packagingCountUnit(r.cargoPackagingType)}` : null,
  r.cargoWeightKg ? num(r.cargoWeightKg, 'kg') : null,
].filter(Boolean).join(' · ') || '-'
