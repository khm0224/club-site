import {
  cargoTypeLabel, driveMinutes, handlingLabels, num, packagingCountUnit, packagingQuantitySummary, paymentLabel, shortAddr, temperatureLabel, toMs,
} from '../../../utils/format'
import { requestVehicleLabel } from '../../../utils/vehicleConditions'
import { coldLabel, dayTime, placeOf, vehicleText } from '../open-list/requestText'

/*
 * 기사 요청 상세(D-03)가 쓰는 경로 · 화물 · 조건 글자 만들기 (OpenShipmentDetail 응답 값만 씀)
 * 시안: Claude outputs/3차_계획서/시안/기사요청상세.html
 *
 * 복사해 온 곳 (components/company/RequestPlanPanels.jsx, 커밋 ebc5d96 기준):
 *   - WORK (지점 작업 이름)                 : 6번째 줄
 *   - RequestRouteCard 의 points 만들기       : 14 ~ 23번째 줄 (함수 전체 13 ~ 53)
 *     최초 상차지 → 경유지(seq 순) → 최종 목적지 → (ROUND_TRIP 이면) 복귀지 = 출발지, 시각 칸 선택 규칙 포함
 *   - RequestCargoCard 의 stopLabels · pointLabel : 57 ~ 59번째 줄, 화물 상차 → 하차 칸 규칙 : 73번째 줄
 *     (지점 id 가 null 이면 최초 상차지 / 최종 하차지, returnsToOrigin 이면 최종 납품지 → 복귀지)
 *   - RequestCargoCard 총 운송량 · 내역 없음 대체 : 81 · 84번째 줄
 *   - RequestConditionsCard 필요 차량 · 혼적 · 작업 : 92 · 94 · 97번째 줄
 * 화면 모양(그리기)만 다르고 지점 · 화물 해석은 같음.
 * keep in sync with RequestPlanPanels.jsx until both use one shared module (D-26)
 */

export const WORK = { PICKUP: '상차', DROPOFF: '하차', BOTH: '상차 · 하차' }

/**
 * 지점 목록. key: 'pickup' · stopId · 'delivery' · 'return'
 * kind: up(상차) · mid(경유) · down(하차 · 납품) · back(복귀) — 이름 색 고르기용
 * at: 그 지점의 예정 시각 (RequestRouteCard 와 같은 칸), timeLabel: 그 시각의 이름
 */
export function pointsOf(data) {
  const round = data.tripType === 'ROUND_TRIP'
  const stops = data.stops ?? []
  return [
    { key: 'pickup', kind: 'up', label: '상차', address: data.pickupAddress, detailAddress: data.pickupDetailAddress,
      place: placeOf(data.pickupSido, data.pickupSigungu, data.pickupAddress), timeLabel: '상차 예정', at: data.pickupAt, memo: data.pickupMemo },
    ...stops.map((stop) => ({ ...stop, key: stop.stopId, kind: 'mid', label: `경유 ${stop.seq}`,
      place: shortAddr(stop.address), timeLabel: '경유 예정', at: stop.scheduledAt })),
    { key: 'delivery', kind: 'down', label: round ? '납품' : '하차', address: data.deliveryAddress, detailAddress: data.deliveryDetailAddress,
      place: placeOf(data.deliverySido, data.deliverySigungu, data.deliveryAddress),
      timeLabel: round ? '납품 예정' : '하차 기한', at: round ? data.deliveryAt : data.deliveryDueAt, memo: data.deliveryMemo },
    ...(round ? [{ key: 'return', kind: 'back', label: '복귀', address: data.pickupAddress, detailAddress: data.pickupDetailAddress,
      place: placeOf(data.pickupSido, data.pickupSigungu, data.pickupAddress), timeLabel: '복귀 기한', at: data.deliveryDueAt, memo: data.pickupMemo }] : []),
  ]
}

/** 화물이 실리는 지점 · 내리는 지점의 key (RequestCargoCard 73번째 줄 규칙) */
export const cargoFromKey = (item) => (item.pickupStopId == null ? (item.returnsToOrigin ? 'delivery' : 'pickup') : item.pickupStopId)
export const cargoToKey = (item) => (item.returnsToOrigin ? 'return' : item.deliveryStopId == null ? 'delivery' : item.deliveryStopId)

/** "식품 6 팔레트" */
export const cargoQty = (item) => `${num(item.quantity)} ${packagingCountUnit(item.quantityUnit)}`
const cargoShort = (item) => `${item.name} ${cargoQty(item)}`

/** 지점별 "싣기: … · 내리기: …" (그 지점에서 실리거나 내리는 화물이 없으면 null) */
export function workLine(point, items) {
  const load = items.filter((i) => String(cargoFromKey(i)) === String(point.key)).map(cargoShort)
  const unload = items.filter((i) => String(cargoToKey(i)) === String(point.key)).map(cargoShort)
  return [unload.length && `내리기: ${unload.join(' · ')}`, load.length && `싣기: ${load.join(' · ')}`].filter(Boolean).join(' · ') || null
}

/** 요약용 짧은 이름 "경기 평택시" → "평택" (마지막 낱말의 시 · 군 · 구를 뗌) */
export const tinyPlace = (place) => {
  const last = String(place ?? '-').split(' ').filter(Boolean).pop() ?? '-'
  return last.length > 2 && /[시군구]$/.test(last) ? last.slice(0, -1) : last
}

/** 경로 펼치기 요약 "지점 3곳 · 평택 → 화성 → 성동 · 83.6km" */
export const routeSummary = (data, points) => [
  `지점 ${points.length}곳`,
  points.map((p) => tinyPlace(p.place)).join(' → '),
  data.distanceKm != null ? num(data.distanceKm, 'km') : null,
].filter(Boolean).join(' · ')

/** 수량 합계 (RequestCargoCard 84번째 줄: 내역이 없으면 요청의 수량 · 포장 단위) */
export const quantityTotal = (data) => {
  const items = data.cargoItems ?? []
  return packagingQuantitySummary(items.length ? items : [{ quantity: data.cargoQuantity, quantityUnit: data.cargoPackagingType }])
}

/** 화물 펼치기 요약 "3종 · 6 팔레트 · 20 박스 · 3,080kg" */
export const cargoSummary = (data) => {
  const n = data.cargoItems?.length ?? 0
  return [n ? `${n}종` : null, quantityTotal(data) || null, data.cargoWeightKg != null ? num(data.cargoWeightKg, 'kg') : null].filter(Boolean).join(' · ') || '-'
}

/** 혼적 (RequestConditionsCard 94번째 줄과 같은 값, 이름만 기사 말로) */
export const loadText = (loadType) => (loadType === 'SHARED_ALLOWED' ? '혼적 가능' : loadType === 'EXCLUSIVE' ? '단독' : null)

/** 작업 (RequestConditionsCard 97번째 줄의 리프트 · 기사 상하차) */
export const workNeeds = (data) => [data.requiresLift && '리프트 필요', data.requiresDriverLoading && '기사 상하차 필요'].filter(Boolean)

/** 조건 펼치기 요약 "단독 · 리프트 · 인수증 (후불) · 요청 사항 있음" */
export const conditionSummary = (data) => [
  loadText(data.loadType),
  data.requiresLift ? '리프트' : null,
  data.requiresDriverLoading ? '기사 상하차' : null,
  data.paymentMethod ? paymentLabel(data.paymentMethod) : null,
  data.notes ? '요청 사항 있음' : null,
].filter(Boolean).join(' · ') || '특별한 조건 없음'

/** 조건 펼치기 안 목록 [이름, 값] */
export const conditionFacts = (data) => [
  ['화물 종류', cargoTypeLabel(data.cargoType)],
  ['필요 차량', `${requestVehicleLabel(data.requiredVehicleType, data.cargoTemperature)} ${num(data.requiredTonnage, '톤')}`],
  ['운송 온도', temperatureLabel(data.cargoTemperature)],
  ['작업', workNeeds(data).join(' · ') || '없음'],
  ['적재', loadText(data.loadType) === '단독' ? '단독 (혼적 안 됨)' : loadText(data.loadType) ?? '—'],
  ['결제', paymentLabel(data.paymentMethod)],
  ['요청 사항', data.notes || '없음'],
]

/** 주의 태그 (없으면 빈 배열 → 줄을 그리지 않음): 온도 → 취급 주의 → 리프트 → 긴급 */
export const cautionTags = (data) => [
  ...(coldLabel(data) ? [{ label: coldLabel(data), tone: 'cold' }] : []),
  ...handlingLabels(data).map((label) => ({ label, tone: 'care' })),
  ...(data.requiresLift ? [{ label: '리프트 필요', tone: 'plain', strong: true }] : []),
  ...(data.requiresDriverLoading ? [{ label: '기사 상하차', tone: 'plain', strong: true }] : []),
  ...(data.urgent ? [{ label: '긴급', tone: 'hot' }] : []),
]

/** 기본 태그: 차량(굵게) → 화물 합계 → 결제 → 화물 종류 */
export const basicTags = (data) => {
  const n = data.cargoItems?.length ?? 0
  const weight = data.cargoWeightKg != null ? num(data.cargoWeightKg, 'kg') : null
  return [
    { label: vehicleText(data), tone: 'veh', strong: true },
    ...(n || weight ? [{ label: [n ? `${n}종` : null, weight].filter(Boolean).join(' · '), tone: 'plain' }] : []),
    ...(data.paymentMethod ? [{ label: paymentLabel(data.paymentMethod), tone: 'plain' }] : []),
    ...(data.cargoType ? [{ label: cargoTypeLabel(data.cargoType), tone: 'plain' }] : []),
  ]
}

/**
 * 도착 예상은 거리 기반 미리보기이며 저장된 하차 기한과 구분합니다.
 * toMs 는 한국 시간 기준 → toISOString(UTC) 대신 로컬 값으로 문자열을 만들어 dayTime 에 넘김 (985ce4d 의 9시간 오차 고침 유지)
 */
export function estimatedArrival(at, km) {
  const start = toMs(at)
  const minutes = driveMinutes(km)
  if (start == null || minutes == null) return '—'
  const d = new Date(start + minutes * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return dayTime(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`)
}

/** 지도 길찾기 주소 (ui.jsx MapLink 와 같은 카카오맵 주소) */
export const mapUrl = (addr) => `https://map.kakao.com/link/search/${encodeURIComponent(addr)}`
