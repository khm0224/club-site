import { useId, useState } from 'react'
import { FOCUS } from '../../common/ui'
import { cargoTypeLabel, handlingLabels, loadTypeLabel, num, packagingCountUnit, packagingLabel, packagingQuantitySummary, paymentLabel, perKm, temperatureLabel, toMs, vehicleLabel, won } from '../../../utils/format'
import { requestVehicleLabel } from '../../../utils/vehicleConditions'
import { CARD, ENTER, enterDelay } from '../office'
import { CardHead, Swap } from '../OfficeParts'
import Collapse, { Chevron } from './Collapse'
import { shortMs, whenMs } from './detailText'

/* 요청 상세 정보 판 3개: ② 시각 3칸 · ④ 화물 · 조건 · 오른쪽 운송비 (시안 화주요청상세 1번) */

/**
 * ② 편도: 상차 예정 · 도착 예상(계산) 또는 실제 하차 · 하차 기한 / 왕복: 상차 예정 · 하차 예정(deliveryAt) · 복귀 기한(deliveryDueAt)
 * 상차 지남 · 늦은 도착 예상(왕복은 하차 예정보다 늦음)은 빨강
 */
export function TimesCard({ data, now, arriveMs, late, delay = 2 }) {
  const a = data.assignment
  const delivered = data.status === 'DELIVERED' || data.status === 'COMPLETED'
  const pick = toMs(data.pickupAt)
  const pickLate = data.status === 'REQUESTED' && pick != null && pick <= now
  const round = data.tripType === 'ROUND_TRIP'
  const cells = round ? [
    ['상차 예정', whenMs(pick, now), pickLate],
    ['하차 예정', whenMs(toMs(data.deliveryAt), now), late],
    ['복귀 기한', whenMs(toMs(data.deliveryDueAt), now), false],
  ] : [
    ['상차 예정', whenMs(pick, now), pickLate],
    delivered
      ? ['실제 하차', a?.deliveredAt ? `${shortMs(toMs(a.deliveredAt), now)} 하차` : '—', false]
      : ['도착 예상 (계산)', arriveMs != null && data.status !== 'CANCELLED' ? `약 ${whenMs(arriveMs, now)}` : '—', late],
    ['하차 기한', whenMs(toMs(data.deliveryDueAt), now), false],
  ]
  return (
    <section aria-label="시각" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <dl className="grid grid-cols-3">
        {cells.map(([k, v, red], i) => (
          <div key={k} className={`min-w-0 px-5 py-3 ${i < 2 ? 'border-r border-gray-100' : ''}`}>
            <dt className="text-[14px] font-medium leading-5 text-gray-600">{k}</dt>
            <dd className={`mt-0.5 text-[18px] font-bold leading-[26px] tabular-nums ${red ? 'text-red-700' : 'text-gray-900'}`}><Swap value={v} /></dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** ④ 화물 · 조건 (+ 개별 화물이 있으면 이 차량 배정분) */
export function CargoCard({ data, delay = 3 }) {
  const items = data.cargoItems ?? []
  const stopLabels = new Map((data.stops ?? []).map((s) => [s.stopId, `경유지 ${s.seq}`]))
  const pointLabel = (id, fallback) => (id == null ? fallback : stopLabels.get(id) ?? '경유지')
  const handling = handlingLabels(data)
  const work = [data.requiresLift && '리프트 필요', data.requiresDriverLoading && '기사 상하차 필요'].filter(Boolean)
  const rows = [
    ['화물', [cargoTypeLabel(data.cargoType), data.cargoQuantity ? `${packagingLabel(data.cargoPackagingType)} ${num(data.cargoQuantity)}` : null, data.cargoWeightKg != null && num(data.cargoWeightKg, 'kg')].filter(Boolean).join(' · ')],
    ['온도', temperatureLabel(data.cargoTemperature) ?? '—'],
    ['차', `${requestVehicleLabel(data.requiredVehicleType, data.cargoTemperature)} ${num(data.requiredTonnage, '톤')} 이상`],
    ['다룰 때', handling.length ? <span className="flex flex-wrap gap-1.5">{handling.map((h) => <span key={h} className="inline-flex h-[26px] items-center rounded-md bg-gray-100 px-2 text-[14px] font-semibold text-gray-700">{h}</span>)}</span> : '—'],
    ['작업', [data.loadType && loadTypeLabel(data.loadType), ...work].filter(Boolean).join(' · ') || '—'],
    ['결제', paymentLabel(data.paymentMethod) ?? '—'],
    ['요청 사항', <span className="whitespace-pre-wrap font-medium">{data.notes || '없음'}</span>],
  ]
  return (
    <section aria-labelledby="cargo-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <CardHead id="cargo-h" title="화물 · 조건" />
      <div className="px-5 pb-[18px] pt-3">
        <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[15px] leading-[22px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-medium text-gray-600">{k}</dt>
              <dd className="min-w-0 break-words font-semibold text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
        {items.length === 0 && (
          <div className="mt-4 border-t border-gray-100 pt-3 text-[14px] leading-5 text-gray-600">
            <p>이 요청에는 개별 화물 내역이 없습니다. 기존 화물 요약: {cargoTypeLabel(data.cargoType)} · {packagingLabel(data.cargoPackagingType)}</p>
            <p className="mt-1">최대 동시 적재량 <b className="font-semibold text-gray-900">{data.maxOnboardWeightKg != null ? num(data.maxOnboardWeightKg, 'kg') : '—'}</b></p>
          </div>
        )}
        {items.length > 0 && (
          <div className="mt-4 border-t border-gray-100 pt-3">
            <h3 className="text-[15px] font-semibold text-gray-900">개별 화물 · 이 차량 배정분</h3>
            <ul className="mt-1.5">
              {items.map((it) => (
                <li key={it.cargoItemId} className="border-t border-gray-100 py-2 text-[14px] leading-5 first:border-t-0">
                  <p className="font-semibold text-gray-900">{it.name} <span className="font-medium tabular-nums text-gray-700">· {num(it.quantity)} {packagingCountUnit(it.quantityUnit)} · {num(it.weightKg, 'kg')}</span></p>
                  <p className="text-gray-600">{pointLabel(it.pickupStopId, it.returnsToOrigin ? '최종 납품지' : '최초 상차지')} → {it.returnsToOrigin ? '복귀지 (출발지)' : pointLabel(it.deliveryStopId, '최종 하차지')}{it.description ? ` · ${it.description}` : ''}</p>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[14px] leading-5 text-gray-600">
              총 <b className="font-semibold text-gray-900">{packagingQuantitySummary(items)} · {num(data.cargoWeightKg, 'kg')}</b>
 · 최대 동시 적재량 <b className="font-semibold text-gray-900">{data.maxOnboardWeightKg != null ? num(data.maxOnboardWeightKg, 'kg') : '—'}</b>
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

/**
 * 운송비: 금액 하나(28px) + "차량 1대 기준 · km당 약" + "등록할 때 확정된 금액이에요" + [요금 구성 보기](접힘)
 * 지금 요금표로 다시 계산한 합계가 확정 금액과 다르면 구성 대신 한 줄 안내 (요금 미리보기 API 실패면 구성 없음)
 */
export function FareCard({ data, parts, delay = 3 }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const unit = perKm(data.estimatedFare, data.distanceKm)
  const rows = parts && [
    ['기본 요금', parts.baseFee, '모든 운송 공통'],
    ['거리 요금', parts.distanceFee, num(data.distanceKm, 'km')],
    ['톤수 요금', parts.tonnageFee, num(data.requiredTonnage, '톤')],
    ['차종 추가', parts.vehicleFee, vehicleLabel(data.requiredVehicleType)],
    ['화물 추가', parts.cargoFee, [temperatureLabel(data.cargoTemperature), data.fragile && '파손 주의'].filter(Boolean).join(' · ')],
    // 경유 · 긴급 · 왕복 할인은 해당될 때만 줄을 보임 (빠뜨리면 줄 합계가 총액과 안 맞음). 할인은 음수로 더함 (khm QA)
    ...[
      ['경유 추가', parts.stopFee, `경유지 ${data.stops?.length ?? 0}곳`],
      ['긴급 운송', parts.urgentFee, '기본 · 거리 · 톤수의 20%'],
      ['왕복 할인', -(parts.roundTripDiscount ?? 0), '거리 요금의 20%'],
    ].filter((r) => Number(r[1]) !== 0),
  ]
  const sum = rows ? rows.reduce((a, r) => a + (Number(r[1]) || 0), 0) : 0
  const total = parts?.total ?? sum
  const round = parts?.total != null ? parts.total - sum : 0
  const same = !!parts && Number(total) === Number(data.estimatedFare)
  return (
    <section aria-labelledby="fare-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <CardHead id="fare-h" title="운송비" />
      <div className="px-5 pb-4 pt-3">
        <p className="text-[28px] font-bold leading-9 tabular-nums text-gray-900">{won(data.estimatedFare)}</p>
        <p className="mt-0.5 text-[14px] leading-5 tabular-nums text-gray-600">차량 1대 기준{unit ? ` · km당 약 ${won(unit)}` : ''}</p>
        <p className="mt-2.5 text-[14px] leading-5 text-gray-700">등록할 때 확정된 금액이에요. 플랫폼 수수료가 포함돼 있어요.</p>
        {parts && !same && <p className="mt-1 text-[14px] leading-5 text-gray-700">지금 요금표로 다시 계산하면 금액이 달라 구성은 보여 주지 않아요. 받는 금액은 위 확정 금액이에요.</p>}
        {parts && same && (
          <>
            <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}
              className={`mt-1 inline-flex min-h-10 items-center gap-1 rounded px-1 text-[15px] font-semibold text-gray-700 transition-colors duration-(--co-d1) hover:text-gray-900 motion-reduce:transition-none ${FOCUS}`}>
              요금 구성 {open ? '접기' : '보기'}<Chevron open={open} />
            </button>
            <Collapse id={panelId} open={open}>
              <dl className="mt-1 border-t border-gray-100 pt-2 text-[14px] leading-5 tabular-nums">
                {rows.map(([k, v, why]) => (
                  <div key={k} className="flex justify-between gap-2 py-1">
                    <dt className="min-w-0 text-gray-700">{k} <span className="text-gray-600">· {v ? why : '해당 없음'}</span></dt>
                    <dd className={v ? 'font-semibold text-gray-900' : 'text-gray-600'}>{won(v)}</dd>
                  </div>
                ))}
                {round > 0 && (
                  <div className="flex justify-between gap-2 py-1">
                    <dt className="text-gray-700">끝전 <span className="text-gray-600">· 100원 단위 올림</span></dt>
                    <dd className="font-semibold text-gray-900">{won(round)}</dd>
                  </div>
                )}
                <div className="mt-1 flex justify-between gap-2 border-t border-gray-200 pt-1.5 text-[15px]">
                  <dt className="font-semibold text-gray-900">합계</dt>
                  <dd className="font-bold text-gray-900">{won(total)}</dd>
                </div>
              </dl>
            </Collapse>
          </>
        )}
      </div>
    </section>
  )
}
