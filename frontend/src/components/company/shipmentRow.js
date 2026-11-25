import { areaShort, driveMinutes, elapsedText, num, packagingLabel, shortAddr, temperatureLabel, toMs } from '../../utils/format'
import { requestVehicleLabel } from '../../utils/vehicleConditions'
import { waitingLongText } from '../../utils/recruitment'

/*
 * "운송 한 줄" 계산 (화주 홈 · 요청 목록 같이). 목록 API 에 있는 값만 씀
 * 없는 값(차 번호 · 지원자 수 · 상차 끝 · 완료 · 취소 시각)은 보여 주지 않음
 */
const DAY = 86400000
const WD = '일월화수목금토'
const pad = (n) => String(n).padStart(2, '0')
const startOfDay = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }

export const hhmm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
/** 11.18(수) */
export const monthDay = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}.${d.getDate()}(${WD[d.getDay()]})` }
/** 오늘 · 내일 · 어제, 그 밖은 11.18(수) */
export function dayWord(ms, now) {
  const diff = Math.round((startOfDay(ms) - startOfDay(now)) / DAY)
  return { '-1': '어제', 0: '오늘', 1: '내일' }[diff] ?? monthDay(ms)
}

/**
 * 한 지점의 짧은 이름: 시 · 구 ("인천 연수구"). long 이면 그다음 동 · 읍 · 면 · 리 · 가까지 ("인천 연수구 송도동")
 * 주소 앞부분에서 시도 · 시군구 낱말을 건너뛴 바로 다음 낱말이 동 · 읍 · 면 · 리 · 가로 끝날 때만 (도로명 · 번지는 안 붙임)
 */
function placeOf(addr, sido, sigungu, long) {
  const has = sido || sigungu
  const area = has ? areaShort(sido, sigungu) : shortAddr(addr)
  if (!long || !addr) return area
  const words = addr.split(' ')
  const skip = new Set([sido, ...(sigungu ?? '').split(' ')].filter(Boolean))
  let i = has ? 0 : 2
  while (has && i < words.length && skip.has(words[i])) i++
  const next = words[i]
  return next && /[동읍면리가]$/.test(next) && !/\d/.test(next) ? `${area} ${next}` : area
}
/** 경로 "인천 연수구 → 부산 강서구" (+ 경유 n). long: 목록 줄은 동 · 읍 · 면까지 ("인천 연수구 송도동 → 부산 강서구 대저동") */
export function routeText(r, long = false) {
  const from = placeOf(r.pickupAddress, r.pickupSido, r.pickupSigungu, long)
  const to = placeOf(r.deliveryAddress, r.deliverySido, r.deliverySigungu, long)
  return `${from} → ${to}${r.stopCount > 0 ? ` · 경유 ${r.stopCount}` : ''}`
}
/** 전체 주소 (title · 낭독기) */
export const fullRoute = (r) => `${r.pickupAddress ?? '-'} → ${r.deliveryAddress ?? '-'}`
/** 무게 · 온도(상온 아님) · 파손 주의 — 글자로만 (예전 CargoTag 그림 대신) */
export const cargoExtras = (r) => [
  r.cargoWeightKg != null && num(r.cargoWeightKg, 'kg'),
  r.cargoTemperature && r.cargoTemperature !== 'AMBIENT' && temperatureLabel(r.cargoTemperature),
  r.fragile && '파손 주의',
].filter(Boolean)
/** 이 건 이름: 적은 이름이 있으면 그것, 없으면 경로 */
export const nameOf = (r) => (r.title?.trim() ? r.title.trim() : routeText(r))
export const vehicleText = (r) => `${num(r.requiredTonnage, '톤')} ${requestVehicleLabel(r.requiredVehicleType, r.cargoTemperature)}`
export const cargoText = (r) => `${packagingLabel(r.cargoPackagingType) ?? '화물'}${r.cargoQuantity ? ` ${num(r.cargoQuantity)}` : ''}`

/** 배차 대기인데 상차 시각이 지남 */
export function isOverdue(r, now) {
  if (r.status !== 'REQUESTED') return false
  const t = toMs(r.pickupAt)
  return t != null && t < now
}
/** 도착 예상 (계산): 상차 예정 + 거리로 계산한 운행 시간 (지금 목록과 같은 방식) */
export function arriveMs(r) {
  const t = toMs(r.pickupAt)
  const m = driveMinutes(r.distanceKm)
  return t == null || m == null ? null : t + m * 60000
}

/**
 * 상태 아래 한 줄: { text, tone: 'bad' | 'wait' | 'delivered' | 'gray', warn } 또는 null (delivered = 하차 완료 보라, 상태 6색)
 * 배차 대기 순서: 상차 지남 → 상차 3시간 안 → 오래 기다려 기사 목록 위로 올라감(서버, utils/recruitment) → 찾는 중
 * waitRows: 오래 기다림을 볼 줄들. 묶음 대표 줄이면 묶음 줄 전부 (경과 시간은 그중 가장 오래 기다린 줄). 기본은 이 줄 하나
 */
export function subLine(r, now, waitRows = [r]) {
  if (r.status === 'REQUESTED') {
    if (isOverdue(r, now)) {
      const e = elapsedText(now - toMs(r.pickupAt))
      return { text: `상차 ${e === '방금' ? '1분' : e} 지남`, tone: 'bad', warn: true }
    }
    // 상차 3시간 안인데 배차 전 (예전 목록 attention 과 같은 기준)
    const left = toMs(r.pickupAt) - now
    if (left < 3 * 3600000) return { text: `상차 ${elapsedText(left).replace('방금', '1분')} 전 · 아직 배차 전`, tone: 'wait' }
    const long = waitingLongText(waitRows, now)
    if (long) return { text: long, tone: 'gray' }
    const t = toMs(r.requestedAt)
    if (t == null) return { text: '찾는 중', tone: 'gray' }
    const e = elapsedText(Math.max(0, now - t))
    return { text: e === '방금' ? '찾는 중 · 방금 등록' : `찾는 중 · ${e}째`, tone: 'gray' }
  }
  if (r.status === 'ASSIGNED' && r.assignmentPending) return { text: '기사님 수락 전', tone: 'gray' } // 선정만 됨 (khm QA)
  if (r.status === 'ASSIGNED') return { text: '상차 전', tone: 'gray' } // ASSIGNED 는 늘 상차 전
  if (r.status === 'PICKED_UP') return { text: '하차지로 가는 중', tone: 'gray' }
  if (r.status === 'DELIVERED') return { text: '완료 확인을 눌러 주세요', tone: 'delivered' }
  return null
}

/**
 * 줄 버튼: 'cancel' · 'confirm' · 'copy' · null
 * mode 'list'(요청 목록) — 예전 목록과 같은 할 일 (ShipmentViews Actions): 배차 대기는 모두 [요청 취소], 하차 완료는 [완료 확인](+ 글자 "다시 요청"),
 *   그 밖(배차 완료 · 운송 중 · 완료 · 취소)은 [다시 요청]
 * mode 'home'(홈 오늘 · 내일) — 손볼 것만: 상차 지난 배차 대기 [요청 취소] · 하차 완료 [완료 확인]
 */
export function actionOf(r, now, mode = 'list') {
  if (mode === 'home') {
    if (isOverdue(r, now)) return 'cancel'
    return r.status === 'DELIVERED' ? 'confirm' : null
  }
  if (r.status === 'REQUESTED') return 'cancel'
  if (r.status === 'DELIVERED') return 'confirm'
  return 'copy'
}

// 묶음 대표 상태: 손볼 것이 먼저 (상차 지남 > 하차 완료 > 배차 대기 > 배차 완료 > 운송 중 > 완료 > 취소)
const RANK = { DELIVERED: 1, REQUESTED: 2, ASSIGNED: 3, PICKED_UP: 4, COMPLETED: 5, CANCELLED: 6 }
export function mostUrgent(rows, now) {
  return rows.reduce((best, r) => {
    const rank = (x) => (isOverdue(x, now) ? 0 : RANK[x.status] ?? 9)
    return rank(r) < rank(best) ? r : best
  })
}

/**
 * 상차일 띠로 나누고, 띠 안에서 같은 groupId 는 한 묶음으로 (보이는 줄만)
 * order: 'desc'(요청 목록, 최근 날 위) · 'asc'(홈, 오늘 위). 띠 안 순서는 받은 순서 그대로
 * 반환: [{ day, label, count, items: [row | { group: true, key, rows }] }]
 */
export function bandsOf(rows, now, order = 'desc') {
  const byDay = new Map()
  for (const r of rows) {
    const t = toMs(r.pickupAt)
    const key = t == null ? -Infinity : startOfDay(t)
    if (!byDay.has(key)) byDay.set(key, [])
    byDay.get(key).push(r)
  }
  return [...byDay.entries()]
    .sort((a, b) => (order === 'asc' ? a[0] - b[0] : b[0] - a[0]))
    .map(([day, list]) => {
      const items = []
      const groups = new Map()
      for (const r of list) {
        if (!r.groupId) { items.push(r); continue }
        if (!groups.has(r.groupId)) {
          const g = { group: true, key: r.groupId, rows: [] }
          groups.set(r.groupId, g)
          items.push(g)
        }
        groups.get(r.groupId).rows.push(r)
      }
      // 이 쪽에 한 대만 보이는 묶음은 보통 줄로 (줄 셋째 칸에 "묶음 1대")
      const flat = items.map((x) => (x.group && x.rows.length === 1 ? { ...x.rows[0], loneInGroup: true } : x))
      const w = day === -Infinity ? '상차일 없음' : dayWord(day, now)
      const label = day === -Infinity ? w : w === monthDay(day) ? w : `${w} ${monthDay(day)}`
      return { day, label, count: list.length, items: flat }
    })
}
