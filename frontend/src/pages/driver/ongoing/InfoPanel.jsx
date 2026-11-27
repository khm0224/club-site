import { FOCUS } from '../../../components/common/ui'
import {
  areaShort, cargoTypeLabel, driveTime, handlingLabels, num, packagingLabel, paymentLabel, temperatureLabel, tripTypeLabel, won,
} from '../../../utils/format'
import FactList from '../open-detail/FactList'
import Fold from '../open-detail/Fold'
import RouteLabel from '../open-list/RouteLabel'
import TagLine from '../open-list/TagLine'
import { cargoText, dayTime, vehicleText } from '../open-list/requestText'
import VisitRows from './VisitRows'
import { isRound, t, visitWord } from './trip'

/*
 * 카드 오른쪽(1280px 이상 460px) · 휴대폰은 아래: 운송 정보
 * 경로 · 태그 → 노란 운송비 상자 → 상차 · 하차 기한(왕복은 하차 예정 · 복귀 기한) · 거리
 * ▾ 지점 N곳 · ▾ 화물 · 조건 (요청 상세 Fold) → 맨 아래 배차 취소(출발 전) 또는 안내 한 줄
 */
export default function InfoPanel({ d, visits, tg, busy, onCancel }) {
  const from = areaShort(d.pickupSido, d.pickupSigungu)
  const to = areaShort(d.deliverySido, d.deliverySigungu)
  const round = isRound(d)
  const hasVisits = Array.isArray(visits) && visits.length > 0
  const accepted = d.assignmentStatus === 'ACCEPTED'

  const facts = [['상차', d.pickupAt ? dayTime(d.pickupAt) : '-']]
  if (round) {
    const dv = hasVisits ? visits.find((v) => v.visitRole === 'DELIVERY') : null
    if (dv?.scheduledAt) facts.push(['하차 예정', dayTime(dv.scheduledAt)])
    facts.push(['복귀 기한', d.deliveryDueAt ? dayTime(d.deliveryDueAt) : '-'])
  } else {
    facts.push(['하차 기한', d.deliveryDueAt ? dayTime(d.deliveryDueAt) : '-'])
  }
  const drive = driveTime(d.distanceKm)
  facts.push(['거리', `${num(d.distanceKm, 'km')}${drive ? ` · ${drive}` : ''}`])

  const cargoFacts = [
    ['화물', [d.cargoType ? cargoTypeLabel(d.cargoType) : null, d.cargoDescription].filter(Boolean).join(' · ') || '-'],
    ['포장 · 수량', d.cargoQuantity ? `${d.cargoPackagingType ? `${packagingLabel(d.cargoPackagingType)} ` : ''}${num(d.cargoQuantity)}` : '-'],
    ['무게', num(d.cargoWeightKg, 'kg')],
    ['온도', d.cargoTemperature ? temperatureLabel(d.cargoTemperature) : '-'],
    ['조심', handlingLabels(d).join(' · ') || '없음'],
    ['리프트', d.requiresLift ? '필요' : '필요 없음'],
    ['차량', vehicleText(d)],
    ['운송', d.tripType ? tripTypeLabel(d.tripType) : '-'],
  ]

  const count = hasVisits ? visits.length : 2
  const visitSummary = hasVisits
    ? visits.map((v) => {
      const done = v.completedAt != null
      const cur = !done && tg.visit?.executionId === v.executionId
      return [visitWord(v), done ? '완료' : cur ? '지금' : t(v.scheduledAt)].filter(Boolean).join(' ')
    }).join(' → ')
    : `${from} → ${to}${accepted ? ' · 출발하면 지점별 진행이 보여요' : ''}`

  return (
    <div className="border-t border-neutral-300 xl:border-l xl:border-t-0">
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <span className="block sm:hidden"><RouteLabel from={from} to={to} stacked /></span>
        <span className="hidden sm:block"><RouteLabel from={from} to={to} /></span>
        <TagLine r={d} />
        <div className="mt-3.5 flex items-baseline justify-between gap-3 border-y-2 border-neutral-900 bg-yellow-50 px-3.5 py-3">
          <span className="text-[18px] font-black leading-7 text-neutral-900">받는 금액</span>
          <span className="min-w-0 text-right">
            <b className="block text-[28px] font-black leading-8 tabular-nums text-red-700">{won(d.estimatedFare)}</b>
            {d.paymentMethod && <span className="mt-0.5 block text-[15px] font-bold leading-5 text-neutral-700">{paymentLabel(d.paymentMethod)}</span>}
          </span>
        </div>
        <div className="mt-2"><FactList facts={facts} /></div>
      </div>
      <Fold title={`지점 ${count}곳`} summary={visitSummary}>
        <VisitRows d={d} visits={visits} tg={tg} />
      </Fold>
      <Fold title="화물 · 조건" summary={cargoText(d)}>
        <FactList facts={cargoFacts} />
      </Fold>
      <div className="border-t border-neutral-300 px-4 sm:px-6">
        {accepted ? (
          <button type="button" aria-disabled={busy || undefined} onClick={() => { if (!busy) onCancel() }}
            className={`inline-flex h-12 items-center rounded-none text-[16px] font-extrabold text-neutral-600 underline underline-offset-4 hover:text-neutral-900 aria-disabled:opacity-60 ${FOCUS}`}>
            배차 취소
          </button>
        ) : (
          <p className="py-3 text-[15px] font-bold leading-[22px] text-neutral-600">출발 후에는 배차를 취소할 수 없어요.</p>
        )}
      </div>
    </div>
  )
}
