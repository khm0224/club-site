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
