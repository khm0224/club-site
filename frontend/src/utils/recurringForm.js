// 정기 배송으로 설정 (화주) 폼 검사 — 문구 · 규칙은 서버(RecurringCreateRequest · RecurringService · RecurringDays)와 같게
export const MAX_PERIOD_DAYS = 366

export const RECURRING_MSG = {
  days: '반복 요일을 한 개 이상 골라 주세요.',
  timeEmpty: '상차 시각을 입력해 주세요.',
  startEmpty: '시작일을 입력해 주세요.',
  startPast: '시작일은 오늘 이후여야 합니다.',
  endEmpty: '종료일을 입력해 주세요.',
  endBeforeStart: '종료일은 시작일 이후여야 합니다.',
  endPast: '종료일은 오늘 이후여야 합니다.',
  periodLong: `기간은 최대 ${MAX_PERIOD_DAYS}일까지 정할 수 있습니다.`,
  confirm: '위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요.',
}

const ymdToMs = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))

/**
 * 화면 순서대로 (객체 순서 = 칸 순서 → 첫 오류 칸에 포커스). today = 'YYYY-MM-DD'
 * form: { days[], pickupTime, startDate, endDate, confirmed }
 */
export function validateRecurring(form, today) {
  const errs = {}
  if (!form.days?.length) errs.days = RECURRING_MSG.days
  if (!form.pickupTime) errs.pickupTime = RECURRING_MSG.timeEmpty
  if (!form.startDate) errs.startDate = RECURRING_MSG.startEmpty
  else if (form.startDate < today) errs.startDate = RECURRING_MSG.startPast
  if (!form.endDate) errs.endDate = RECURRING_MSG.endEmpty
  else if (form.startDate && form.endDate < form.startDate) errs.endDate = RECURRING_MSG.endBeforeStart
  else if (form.endDate < today) errs.endDate = RECURRING_MSG.endPast
  else if (form.startDate && ymdToMs(form.endDate) - ymdToMs(form.startDate) > MAX_PERIOD_DAYS * 86400000) errs.endDate = RECURRING_MSG.periodLong
  if (!form.confirmed) errs.confirmed = RECURRING_MSG.confirm
  return errs
}

// 서버는 칸 이름 없이 문구만 보냄 → 문구 속 낱말로 칸을 찾음. "종료일은 시작일 이후…"는 종료일 칸이라 종료일을 먼저 봄
const SERVER_FIELD = [
  ['days', '반복 요일'],
  ['pickupTime', '상차 시각'],
  ['endDate', '종료일'],
  ['endDate', '기간'],
  ['startDate', '시작일'],
  ['vehicleCount', '차량 대수'],
  ['preferDriver', '우선 배정'],
  ['confirmed', '위험물'],
]
/** 서버 문구 → 칸 이름 (못 찾으면 undefined → 버튼 위 안내) */
export const recurringFieldOf = (message) => SERVER_FIELD.find(([, word]) => (message ?? '').includes(word))?.[0]
