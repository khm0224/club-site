import { areaShort, dayLabel, hourMinute, num, packagingCountUnit, shortAddr, toMs } from '../../../utils/format'
import { dayTime } from '../open-list/requestText'

/*
 * 진행 중 카드 글자 만들기 (응답 값만 씀: AssignmentResponse · VisitItem)
 * 시안: Claude outputs/3차_계획서/시안/기사진행중.html
 * deliveryDueAt = 운송 전체 기한 (편도 = 하차 기한, 왕복 = 출발지 복귀 기한, db/화물_ver18.sql)
 *   → 왕복 하차 지점은 그 지점의 scheduledAt(= deliveryAt) "예정", 복귀 지점의 scheduledAt 은 deliveryDueAt
 */

/** 지점 역할별 글자 */
export const ROLE = {
  PICKUP: { word: '상차', place: '상차지', going: '상차지로 가는 중', working: '상차 작업 중', phone: '상차 담당 전화', memo: '상차 메모', done: '상차 완료' },
  STOP: { word: '경유지', place: '경유지', going: '경유지로 가는 중', working: '경유지 작업 중', phone: '경유지 전화', memo: '경유지 메모', done: '경유지 완료' },
  DELIVERY: { word: '하차', place: '하차지', going: '하차지로 가는 중', working: '하차 작업 중', phone: '받는 분 전화', memo: '하차 메모', done: '하차 완료' },
  RETURN: { word: '복귀', place: '복귀지', going: '복귀지로 가는 중 (왕복)', working: '복귀 작업 중', phone: '복귀지 전화', memo: '복귀 메모', done: '복귀 완료' },
}

export const isRound = (d) => d.tripType === 'ROUND_TRIP'
export const isRunning = (d) => d.assignmentStatus === 'DEPARTED' || d.assignmentStatus === 'PICKED_UP'

/** 시각: 오늘이면 "10:00", 다른 날이면 "내일 10:00" · "11.21 (토) 10:00" */
export const t = (s) => (s ? (dayLabel(s).today ? hourMinute(s) : dayTime(s)) : null)

/** 단계 줄 · 지점 목록에 쓰는 지점 이름 (경유지는 "경유지 1") */
export const visitWord = (v) => (v.visitRole === 'STOP' ? v.visitRoleLabel || ROLE.STOP.word : ROLE[v.visitRole]?.word ?? v.visitRoleLabel)

const pickupArea = (d) => areaShort(d.pickupSido, d.pickupSigungu)
const deliveryArea = (d) => areaShort(d.deliverySido, d.deliverySigungu)

/** 운행 중 먼저(출발 늦은 순 = 최근 출발 먼저), 그다음 출발 전을 상차 시각 순 */
export const sortCards = (arr) => {
  const list = Array.isArray(arr) ? arr : []
  const ms = (s) => toMs(s) ?? Number.MAX_SAFE_INTEGER
  return [...list].sort((a, b) => {
    const ra = isRunning(a) ? 0 : 1
    const rb = isRunning(b) ? 0 : 1
    if (ra !== rb) return ra - rb
    if (ra === 0) return (toMs(b.departedAt) ?? 0) - (toMs(a.departedAt) ?? 0) || b.shipmentAssignmentId - a.shipmentAssignmentId
    return ms(a.pickupAt) - ms(b.pickupAt) || a.shipmentAssignmentId - b.shipmentAssignmentId
  })
}

/*
 * 지금 갈 곳 (= 큰 버튼 · 머리글 · 길찾기 · 전화 · 메모의 대상)
 * role · visit(출발 전 · 지점을 못 받았으면 null) · arrived
 * at + atKind: 머리글 시각 ("until" = ~까지, "plan" = ~예정). 없으면 null
 */
export function targetOf(d, visits) {
  const pickup = { role: 'PICKUP', visit: null, arrived: false, at: d.pickupAt, atKind: 'until', area: pickupArea(d), address: d.pickupAddress, phone: d.pickupContactPhone, memo: d.pickupMemo }
  if (d.assignmentStatus === 'ACCEPTED') return pickup
  const v = Array.isArray(visits) ? visits.find((x) => x.current && !x.completedAt) : null
  if (!v) {
    // 지점을 아직 못 받음: 배차 상태로 짐작 (상차 전 = 상차지, 상차 뒤 = 하차지)
    if (d.assignmentStatus === 'DEPARTED') return pickup
    return { role: 'DELIVERY', visit: null, arrived: false, at: isRound(d) ? null : d.deliveryDueAt, atKind: 'until', area: deliveryArea(d), address: d.deliveryAddress, phone: d.deliveryContactPhone, memo: d.deliveryMemo }
  }
  const base = { role: v.visitRole, visit: v, arrived: !!v.arrivedAt, address: v.address, phone: v.contactPhone, memo: v.planMemo }
  switch (v.visitRole) {
    case 'PICKUP':
      return { ...base, at: d.pickupAt ?? v.scheduledAt, atKind: 'until', area: pickupArea(d) }
    case 'DELIVERY':
      return isRound(d)
        ? { ...base, at: v.scheduledAt, atKind: 'plan', area: deliveryArea(d) }
        : { ...base, at: d.deliveryDueAt ?? v.scheduledAt, atKind: 'until', area: deliveryArea(d) }
    default: // STOP · RETURN
      return { ...base, at: v.scheduledAt, atKind: 'until', area: shortAddr(v.address) }
  }
}

/** 머리글: "상차 10:00까지 · 경기 이천시" · "하차 15:00 예정 · 경기 성남시" · "상차지 도착 09:52 · 경기 이천시" */
export function headlineOf(tg) {
  const r = ROLE[tg.role] ?? ROLE.PICKUP
  if (tg.arrived) return `${r.place} 도착 ${t(tg.visit.arrivedAt)} · ${tg.area}`
  if (!tg.at) return `${r.word} · ${tg.area}`
  return `${r.word} ${t(tg.at)}${tg.atKind === 'plan' ? ' 예정' : '까지'} · ${tg.area}`
}

const dur = (ms) => {
  const m = Math.max(1, Math.floor(ms / 60000))
  if (m < 60) return `${m}분`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`
}
/** 남은 시간: 지남 = red-700, 1시간 안 = amber-800, 그 밖 = neutral-700. 도착했거나 시각이 없으면 null */
export function leftOf(tg, now) {
  if (tg.arrived) return null
  const at = toMs(tg.at)
  if (at == null) return null
  const diff = at - now
  if (diff < 0) return { text: `${dur(-diff)} 지남`, tone: 'text-red-700' }
  if (diff < 3600000) return { text: `${dur(diff)} 남음`, tone: 'text-amber-800' }
  return { text: `${dur(diff)} 남음`, tone: 'text-neutral-700' }
}

/** "지금: ○○" */
export function phaseOf(d, tg) {
  if (d.assignmentStatus === 'ACCEPTED') return '출발 전'
  const r = ROLE[tg.role] ?? ROLE.PICKUP
  return tg.arrived ? r.working : r.going
}

/** 마지막 완료 = 편도 하차 · 왕복 복귀 (TripServiceImpl complete 의 DELIVERY · RETURN 분기) */
export const isFinal = (d, v) => !!v && (v.visitRole === 'RETURN' || (v.visitRole === 'DELIVERY' && !isRound(d)))

/*
 * 단계 줄 조각 [{ text, kind: done | cur | todo }]
 * "수락 08:40 → 출발 09:10 → 상차 10:12 → {지금} → {남은 지점}". 수락은 출발 전 · 출발 상태에서만
 */
export function stepsOf(d, visits, tg) {
  const out = []
  const st = d.assignmentStatus
  if ((st === 'ACCEPTED' || st === 'DEPARTED') && d.acceptedAt) out.push({ text: `수락 ${t(d.acceptedAt)}`, kind: 'done' })
  const tail = isRound(d) ? ['상차', '하차', '복귀'] : ['상차', '하차']
  if (st === 'ACCEPTED') {
    out.push({ text: '출발 전', kind: 'cur' })
    tail.forEach((w) => out.push({ text: w, kind: 'todo' }))
    return out
  }
  if (d.departedAt) out.push({ text: `출발 ${t(d.departedAt)}`, kind: 'done' })
  if (Array.isArray(visits) && visits.length > 0 && tg.visit) {
    visits.forEach((v) => {
      if (v.completedAt) out.push({ text: `${visitWord(v)} ${t(v.completedAt)}`, kind: 'done' })
      else if (v.executionId === tg.visit.executionId) {
        const r = ROLE[v.visitRole] ?? ROLE.STOP
        out.push({ text: v.arrivedAt ? `${r.place} 도착 ${t(v.arrivedAt)} · 작업 중` : r.going.replace(' (왕복)', ''), kind: 'cur' })
      } else out.push({ text: visitWord(v), kind: 'todo' })
    })
    return out
  }
  // 지점을 아직 못 받음: 배차 상태로 짐작
  if (st === 'DEPARTED') {
    out.push({ text: ROLE.PICKUP.going, kind: 'cur' })
    tail.slice(1).forEach((w) => out.push({ text: w, kind: 'todo' }))
  } else {
    if (d.pickedUpAt) out.push({ text: `상차 ${t(d.pickedUpAt)}`, kind: 'done' })
    out.push({ text: ROLE.DELIVERY.going, kind: 'cur' })
    if (isRound(d)) out.push({ text: '복귀', kind: 'todo' })
  }
  return out
}

/** 화물 작업 한 줄 "상차 냉장 요구르트 8 팔레트 · 4,200kg" */
export const cargoLine = (c) => `${c.operationLabel} ${c.name} ${num(c.plannedQuantity)} ${packagingCountUnit(c.quantityUnit)} · ${num(c.plannedWeightKg, 'kg')}`

/** 오늘 요약 "다음 일정"의 이름 (머리글과 같은 값) */
export const nextWord = (tg) => (tg.role === 'DELIVERY' && tg.atKind === 'plan' ? '하차 예정' : (ROLE[tg.role] ?? ROLE.PICKUP).word)
