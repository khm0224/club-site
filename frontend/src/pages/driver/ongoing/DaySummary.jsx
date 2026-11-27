import { dayLabel, toMs, won } from '../../../utils/format'
import { dayTime } from '../open-list/requestText'
import { nextWord } from './trip'

/*
 * 오늘 요약 한 줄 (카드 2건 이상일 때만, 카드 아래) — 받아 온 목록 · 지점으로만 계산
 * 오늘 상차: 아직 상차 전(출발 전 · 출발)인 운송 중 상차가 오늘인 것
 * 다음 일정: 카드마다 머리글과 같은 값(지금 갈 곳의 시각) 중 가장 이른 것
 * 운송비 합계: 화주가 낸 운송비 기준
 */
export default function DaySummary({ cards }) {
  const beforePickup = (d) => d.assignmentStatus === 'ACCEPTED' || d.assignmentStatus === 'DEPARTED'
  const todayPickups = cards.filter(({ d }) => beforePickup(d) && dayLabel(d.pickupAt).today).length
  const next = cards
    .filter(({ tg }) => !tg.arrived && toMs(tg.at) != null)
    .sort((a, b) => toMs(a.tg.at) - toMs(b.tg.at))[0]
  const total = cards.reduce((sum, { d }) => sum + (d.estimatedFare ?? 0), 0)
  return (
    <p className="-mx-4 mt-4 rounded-none border-y border-neutral-900 bg-white px-4 py-3 text-[16px] font-bold leading-6 text-neutral-700 sm:mx-0 sm:border">
      진행 중 <b className="font-black tabular-nums text-neutral-900">{cards.length}건</b>
      {' · '}오늘 상차 <b className="font-black tabular-nums text-neutral-900">{todayPickups}건</b>
      {' · '}다음 일정 <b className="font-black tabular-nums text-neutral-900">{next ? `${dayTime(next.tg.at)} ${nextWord(next.tg)}` : '-'}</b>
      {' · '}받는 금액 합계 <b className="font-black tabular-nums text-neutral-900">{won(total)}</b>
    </p>
  )
}
