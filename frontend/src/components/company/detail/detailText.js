import { driveMinutes, elapsedText, hourMinute, toMs } from '../../../utils/format'
import { dayWord, hhmm } from '../shipmentRow'
import { isWaitingLong } from '../../../utils/recruitment'

/*
 * 화주 요청 상세 계산 (3차 시안 화주요청상세). 상세 응답에 있는 값만 씀
 * - 기사 평점은 상세 응답에 없어서 보여 주지 않음
 * - 완료 확인 시각은 따로 없어 배차의 endedAt (완료 상태일 때만)
 */
const HOUR = 3600000

/** "오늘 11:00" · "내일 06:00" · "11.19(목) 11:00" */
export const whenMs = (ms, now) => (ms == null ? '—' : `${dayWord(ms, now)} ${hhmm(ms)}`)
/** 단계 아래 짧은 시각: 오늘은 "06:40", 어제 · 내일은 "어제 16:10", 그 밖은 "11.18 15:00" */
export function shortMs(ms, now) {
  if (ms == null) return ''
  const w = dayWord(ms, now)
  if (w === '오늘') return hhmm(ms)
  if (w === '어제' || w === '내일') return `${w} ${hhmm(ms)}`
  const d = new Date(ms)
  return `${d.getMonth() + 1}.${d.getDate()} ${hhmm(ms)}`
}

/**
 * 지금 단계 (자동 확인으로 바뀐 걸 알아채는 데도 씀)
 * REQ · PENDING · ASSIGNED(출발 전) · DEPARTED · PICKED · DELIVERED · COMPLETED · CANCELLED
 */
export function phaseOf(data) {
  const s = data?.status
  const a = data?.assignment
  if (s === 'CANCELLED' || s === 'COMPLETED' || s === 'DELIVERED') return s
  if (s === 'REQUESTED') return 'REQ'
  if (a?.status === 'PENDING') return 'PENDING'
  if (a?.pickedUpAt || s === 'PICKED_UP') return 'PICKED'
  if (a?.departedAt) return 'DEPARTED'
  return 'ASSIGNED'
}

// 자동 확인으로 단계가 넘어갔을 때 오른쪽 아래 알림 (지금 제목이 role=status 로 읽히므로 알림은 화면 표시만)
export const AUTO_MSG = {
  REQ: '기사님이 수락하지 않아 다시 기사님을 찾고 있어요',
  PENDING: '기사님을 선정했어요 · 기사님이 수락하면 배차가 확정돼요',
  ASSIGNED: '기사님이 배차를 수락했어요',
  DEPARTED: '기사님이 상차지로 출발했어요',
  PICKED: '상차가 끝났어요 · 하차지로 가는 중',
  DELIVERED: '하차가 끝났어요 · 완료 확인을 눌러 주세요',
  COMPLETED: '완료 확인했어요 · 정산으로 넘어가요',
  CANCELLED: '요청이 취소됐어요',
}

/** 도착 예상(계산): 실제 상차했으면 그 시각부터, 아니면 상차 예정부터 거리로 */
export function arriveOf(data) {
  const drive = driveMinutes(data.distanceKm)
  const start = toMs(data.assignment?.pickedUpAt) ?? toMs(data.pickupAt)
  return start != null && drive != null ? start + drive * 60000 : null
}

/** "하차 기한보다 40분 먼저 도착했어요." (왕복은 "복귀 기한보다 …") */
const beforeDue = (at, due, word = '하차') => (at <= due
  ? `${word} 기한보다 ${elapsedText(due - at).replace('방금', '1분 안')} 먼저 도착했어요.`
  : `${word} 기한보다 ${elapsedText(at - due).replace('방금', '1분 안')} 늦게 도착했어요.`)

/** 지점 진행에서 그 종류의 지점 (DELIVERY · RETURN) */
const visitOf = (visits, role) => visits?.find((v) => v.visitRole === role) ?? null

/**
 * 지금 카드: 제목(20px) · 경과(회색) · 설명 한 줄 · 경고(있을 때)
 * 왕복(ROUND_TRIP): 배차 · 요청의 하차 완료(deliveredAt · DELIVERED)는 복귀까지 끝난 시각 (서버 TripServiceImpl RETURN)
 *   → 납품지 작업이 끝나 돌아오는 중은 지점 진행(visits)의 DELIVERY 완료로 알아냄. 도착 예상은 하차 예정(deliveryAt)과 비교
 */
export function nowText(data, now, arriveMs, visits) {
  const a = data.assignment
  const name = a?.driverName ? `${a.driverName} 기사님` : '기사님'
  const phase = phaseOf(data)
  const round = data.tripType === 'ROUND_TRIP'
  const pickMs = toMs(data.pickupAt)
  const dueMs = toMs(data.deliveryDueAt)
  const dueWord = round ? '복귀' : '하차'
  const at = (s) => shortMs(toMs(s), now)
  let head
  let extra = ''
  let sub
  let warn = null
  switch (phase) {
    case 'CANCELLED':
      head = '취소된 요청이에요'
      sub = '같은 조건으로 다시 요청하면 경로 · 화물 · 차량이 채워진 채로 시작해요.'
      break
    case 'COMPLETED': {
      head = '운송이 끝났어요'
      const del = toMs(a?.deliveredAt)
      const end = toMs(a?.endedAt)
      sub = [end != null && `${shortMs(end, now)} 완료 확인`, del != null && dueMs != null && beforeDue(del, dueMs, dueWord)].filter(Boolean).join(' · ') || '완료 확인까지 끝났어요.'
      break
    }
    case 'DELIVERED': {
      head = round ? '복귀까지 끝났어요 · 완료 확인을 눌러 주세요' : '하차가 끝났어요 · 완료 확인을 눌러 주세요'
      const del = toMs(a?.deliveredAt)
      sub = [del != null && `${shortMs(del, now)} ${dueWord}`, del != null && dueMs != null && beforeDue(del, dueMs, dueWord)].filter(Boolean).join(' · ') || '하차 내용을 확인하고 완료해 주세요.'
      break
    }
    case 'REQ': {
      // fee 브랜치: 선불 입금 확인 전에는 모집 전 (기사 목록에 안 보임)
      if (data.paymentMethod === 'PREPAID' && data.paymentStatus === 'WAITING') {
        head = '선불 입금 확인 대기'
        sub = '입금이 확인되면 그때 기사님 목록에 올라가고 모집이 시작돼요. 오른쪽 결제 판의 계좌로 입금해 주세요.'
        break
      }
      head = '기사님 찾는 중'
      const t = toMs(data.requestedAt)
      if (t != null) {
        const e = elapsedText(Math.max(0, now - t))
        extra = e === '방금' ? ' · 방금 등록' : ` · ${e}째`
      }
      sub = '지원한 기사님 중에서 골라 선정하면, 그 기사님이 수락할 때 배차가 확정돼요.'
      // 오래 기다려 서버가 기사 목록 위로 올린 요청 (줄 아래 글과 같은 순서: 상차 지남 · 3시간 안 경고가 먼저). 서버 값이 바뀔 수 있어 "24시간"은 쓰지 않음
      if (isWaitingLong(data, now) && !(pickMs - now < 3 * HOUR)) sub = `아직 기사를 기다리고 있어요 · ${sub}`
      if (pickMs != null && pickMs <= now) warn = `상차 시각이 ${elapsedText(now - pickMs).replace('방금', '1분')} 지났는데 아직 배차 전이에요. 요청을 취소하고 상차 시각을 미뤄 다시 요청하거나, 차종 · 톤수 조건을 넓혀 보세요.`
      else if (pickMs != null && pickMs - now < 3 * HOUR) warn = `상차 ${elapsedText(pickMs - now)} 전인데 아직 배차 전이에요. 지원자를 선정하거나 우리 회사 기사에게 바로 배차해 보세요.`
      break
    }
    case 'PENDING':
      head = `${name} 수락을 기다리는 중`
      sub = `${at(a?.assignedAt)} 선정${a?.acceptDeadline ? ` · ${hourMinute(a.acceptDeadline)}까지 응답이 없으면 선정이 풀려요.` : ` · 상차 예정 ${whenMs(pickMs, now)}`}`
      break
    case 'PICKED': {
      const drop = round ? visitOf(visits, 'DELIVERY') : null
      if (drop?.completedAt) {
        head = '하차가 끝나 출발지로 돌아가는 중'
        sub = `${at(drop.completedAt)} 하차${drop.receiverName ? ` · 인수자 ${drop.receiverName}` : ''} · 복귀 기한 ${whenMs(dueMs, now)}`
      } else {
        head = '짐을 싣고 하차지로 가는 중'
        sub = `${at(a?.pickedUpAt)} 상차${arriveMs != null ? ` · 거리로 계산하면 약 ${hhmm(arriveMs)} 도착` : ''}`
      }
      break
    }
    case 'DEPARTED':
      head = `${name}이 상차지로 가는 중`
      sub = `${at(a?.departedAt)} 출발 · 상차 예정 ${whenMs(pickMs, now)}`
      break
    default:
      head = `${name} 배차 완료 · 출발 전`
      sub = `${at(a?.acceptedAt)} 수락 · 상차 예정 ${whenMs(pickMs, now)}`
  }
  // 거리로 계산한 도착 예상이 기한보다 늦음 (진행 중일 때만). 왕복은 하차 예정(deliveryAt)과 비교 — 하차가 끝났으면 비교 안 함
  const target = round ? toMs(data.deliveryAt) : dueMs
  const dropped = round && !!visitOf(visits, 'DELIVERY')?.completedAt
  const late = ['PENDING', 'ASSIGNED', 'DEPARTED', 'PICKED'].includes(phase) && !dropped && arriveMs != null && target != null && arriveMs > target
  if (!warn && late) warn = `거리로 계산한 도착 예상이 ${round ? '하차 예정' : '하차 기한'}보다 늦어요. 받는 분께 미리 알려 두세요. (막힘 · 쉬는 시간은 빠진 대략값)`
  return { head, extra, sub, warn, late }
}

export const STEP_LABELS = ['요청 등록', '기사 수락', '출발', '상차', '하차', '완료 확인']
export const ROUND_STEP_LABELS = ['요청 등록', '기사 수락', '출발', '상차', '하차', '복귀', '완료 확인']

/**
 * 단계: 편도 6개 · 왕복 7개 (하차 다음 복귀). { label, text, gap, prev, state: 'done' | 'cur' | 'todo' } + done(끝난 수) · cur
 * gap: 앞 단계에서 걸린 시간 (둘 다 시각이 있을 때만, 예전 Timeline 과 같음) · prev: 앞 단계 이름 (낭독기 "요청 등록 뒤 45분")
 * 끝난 단계 = 시각이 있는 단계 (완료 상태면 모두, 하차 완료 상태면 완료 확인 앞까지). 지금 단계 = 끝난 바로 다음 (완료 · 취소면 없음)
 * 왕복: 하차 = 지점 진행 DELIVERY 완료 시각, 복귀 = RETURN 완료 시각 (없으면 배차 deliveredAt = 복귀 완료). RETURN 에 도착만 했으면 "HH:MM 도착"
 */
export function stepsOf(data, now, arriveMs, visits) {
  const a = data.assignment
  const phase = phaseOf(data)
  const round = data.tripType === 'ROUND_TRIP'
  const labels = round ? ROUND_STEP_LABELS : STEP_LABELS
  const n = labels.length
  const drop = visitOf(visits, 'DELIVERY')
  const back = visitOf(visits, 'RETURN')
  const end = phase === 'COMPLETED' ? a?.endedAt : null
  const at = (round
    ? [data.requestedAt, a?.acceptedAt, a?.departedAt, a?.pickedUpAt, drop?.completedAt, back?.completedAt ?? a?.deliveredAt, end]
    : [data.requestedAt, a?.acceptedAt, a?.departedAt, a?.pickedUpAt, a?.deliveredAt, end]).map(toMs)
  let done = 0
  while (done < n && at[done] != null) done++
  if (phase === 'COMPLETED') done = n
  if (phase === 'DELIVERED') done = Math.max(done, n - 1)
  const cur = phase === 'COMPLETED' || phase === 'CANCELLED' ? -1 : done
  const pick = toMs(data.pickupAt)
  const eta = arriveMs != null ? `약 ${shortMs(arriveMs, now)}` : ''
  const dropPlan = round ? toMs(data.deliveryAt) : null
  const curWord = [
    '',
    phase === 'PENDING' ? '기다리는 중' : '찾는 중',
    '출발 전',
    `가는 중 · 예정 ${shortMs(pick, now)}`,
    eta ? `가는 중 · ${eta}` : '가는 중',
    ...(round ? [back?.arrivedAt ? `${shortMs(toMs(back.arrivedAt), now)} 도착` : '돌아가는 중'] : []),
    '기다리는 중',
  ]
  const plan = ['', '', '', pick != null ? `예정 ${shortMs(pick, now)}` : '',
    round ? (dropPlan != null ? `예정 ${shortMs(dropPlan, now)}` : eta) : eta,
    ...(round ? [toMs(data.deliveryDueAt) != null ? `기한 ${shortMs(toMs(data.deliveryDueAt), now)}` : ''] : []),
    '']
  const steps = labels.map((label, i) => {
    if (i < done) {
      const raw = i > 0 && at[i] != null && at[i - 1] != null ? elapsedText(Math.max(0, at[i] - at[i - 1])) : null
      return { label, text: at[i] != null ? shortMs(at[i], now) : '', gap: raw === '방금' ? '1분 안' : raw, prev: labels[i - 1], state: 'done' }
    }
    if (i === cur) return { label, text: curWord[i], state: 'cur' }
    return { label, text: plan[i], state: 'todo' }
  })
  return { steps, done, cur }
}
