import { elapsedText } from './format.js'

// Time-based recruitment priority is independent of the optional urgent surcharge.
export function recruitmentPhase(pickupAt, now = Date.now()) {
  const pickup = Date.parse(pickupAt)
  if (!Number.isFinite(pickup)) return null
  const remaining = pickup - now
  return remaining <= 0 ? 'closed' : remaining <= 12 * 60 * 60 * 1000 ? 'urgent' : 'normal'
}

export const urgentSurchargeOf = (request) => request?.urgentSurcharge ?? request?.urgent ?? false

/*
 * 화주 긴급 표시 (한 건 또는 묶음). 서버 urgent 는 "할증 OR 자동"이라 둘을 가를 수 없어 줄마다 따로 정함
 * auto = 배차 대기 + 상차 12시간 안 (recruitmentPhase 'urgent', 화면 1분 시계 now)
 * paid = 할증을 고름 (urgentSurchargeOf: 예전 데이터는 urgent 그대로)
 * 서버는 urgent 인데 위 둘 다 아니면(12시간 선 근처 시계 차이) auto 로 봄 → "긴급"이 사라지지 않게
 */
export function urgencyOf(r, now = Date.now()) {
  const paid = !!urgentSurchargeOf(r)
  const timed = r?.status === 'REQUESTED' && recruitmentPhase(r.pickupAt, now) === 'urgent'
  return { auto: timed || (!!r?.urgent && !paid), paid }
}

/** 칩 목록: [] · [긴급 모집(red)] · [긴급 할증(neutral)] · [긴급 모집(red), 할증(neutral)]. 묶음은 some(auto) / some(paid) */
export function urgentChipsOf(rows, now = Date.now()) {
  const list = (rows ?? []).filter(Boolean).map((r) => urgencyOf(r, now))
  const auto = list.some((u) => u.auto)
  const paid = list.some((u) => u.paid)
  if (auto && paid) return [{ label: '긴급 모집', tone: 'red' }, { label: '할증', tone: 'neutral' }]
  if (auto) return [{ label: '긴급 모집', tone: 'red' }]
  if (paid) return [{ label: '긴급 할증', tone: 'neutral' }]
  return []
}

/** 화주 홈 "긴급 모집" 건수: 배차 대기 중 칩이 긴급 모집인 것 (상차가 이미 지난 건은 "상차 지남" 줄로 가서 뺌) */
export function urgentRecruitingCount(rows, now = Date.now()) {
  return (rows ?? []).filter((r) => r?.status === 'REQUESTED' && recruitmentPhase(r.pickupAt, now) !== 'closed' && urgencyOf(r, now).auto).length
}

/*
 * 오래 기다리는 요청 (화주 줄 · 상세의 "기사 목록 위로 올라감" 안내)
 * 서버 OpenListSettings.boostAfterMinutes (기본 1440 = 24시간): 등록한 지 이만큼 지나도 배차 전이면 기사 목록에서 긴급 다음으로 올림
 * 서버 값은 설정으로 바뀔 수 있지만 화면에서 읽을 방법이 없어 기본값을 그대로 씀 — 서버 값을 바꾸면 여기도 같이
 * 기준은 서버 쿼리와 같음: REQUESTED · 상차 전(pickupAt > now) · requestedAt <= now - 24시간 (딱 24시간째부터)
 */
export const WAIT_LONG_MS = 24 * 60 * 60 * 1000

export function isWaitingLong(r, now = Date.now()) {
  if (r?.status !== 'REQUESTED') return false
  const pickup = Date.parse(r.pickupAt)
  const requested = Date.parse(r.requestedAt)
  if (!Number.isFinite(pickup) || !Number.isFinite(requested)) return false
  return pickup > now && now - requested >= WAIT_LONG_MS
}

/** 묶음: 오래 기다리는 줄 가운데 가장 오래 기다린 줄 (경과 시간은 이 줄로). 없으면 null */
export function longestWaiting(rows, now = Date.now()) {
  return (rows ?? []).filter((r) => isWaitingLong(r, now))
    .reduce((best, r) => (best == null || Date.parse(r.requestedAt) < Date.parse(best.requestedAt) ? r : best), null)
}

/**
 * 줄 아래 안내 글 "기사 목록 위로 올라감 · 26시간 13분째" 또는 null
 * rows: 한 건이면 [r], 묶음이면 그 묶음 줄 전부 — 경과 시간은 대표 줄이 아니라 오래 기다리는 줄 가운데 가장 오래 기다린 줄로
 */
export function waitingLongText(rows, now = Date.now()) {
  const r = longestWaiting(rows, now)
  return r ? `기사 목록 위로 올라감 · ${elapsedText(now - Date.parse(r.requestedAt))}째` : null
}
