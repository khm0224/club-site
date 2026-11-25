import { Alert, FOCUS } from '../../common/ui'
import { num, packagingLabel, toMs } from '../../../utils/format'
import { CARD, ENTER, enterDelay, officeBtn } from '../office'
import { CardHead, OfficeIcon } from '../OfficeParts'
import { shortMs, whenMs } from './detailText'
import DeliveryTimeEditor from './DeliveryTimeEditor'

/*
 * ③ 경로 (시안 화주요청상세 1번 "왼쪽 ③") — 예전 운송 경로 판 + 운행 진행 판(TripProgressCard)의 지점 줄을 한 판으로
 * 지점마다: 표시(상 · 경 · 하 · 복) · 주소 · 상세 · 예정 시각 · 담당자(화주에게는 늘, 예전 RequestPlanPanels 와 같음 — 수락 전이면 "기사님께는 수락한 뒤에 보여요") · 메모
 *   운행이 시작돼 지점 진행(getRequestVisits)이 있으면 그 지점 줄에 도착 · 완료 시각 · 인수자 · 실제 상하차 양 · 기사 메모
 * 지점 진행(visits · error)은 요청 상세가 useRequestVisits 로 불러 넘김 (TripProgressCard 와 같음: 처음 + 요청 상태가 바뀔 때). 실패하면 판 안 한 줄
 */

const MARK = {
  PICKUP: ['상', 'bg-blue-700'],
  STOP: ['경', 'bg-gray-600'],
  DELIVERY: ['하', 'bg-red-700'],
  RETURN: ['복', 'bg-gray-600'],
}
const WORK = { PICKUP: '상차', DROPOFF: '하차', BOTH: '하차 + 상차' }

/** 요청 내용으로 만든 지점 (운행 전) */
function plannedPoints(data) {
  const round = data.tripType === 'ROUND_TRIP'
  return [
    { key: 'pickup', role: 'PICKUP', who: '상차 담당자', label: '최초 상차지', address: data.pickupAddress, detail: data.pickupDetailAddress, contactName: data.pickupContactName, contactPhone: data.pickupContactPhone, timeLabel: '상차 예정', at: data.pickupAt, memo: data.pickupMemo },
    ...(data.stops ?? []).map((s) => ({ key: `s${s.stopId}`, role: 'STOP', who: '대표 담당자', label: `경유지 ${s.seq}${WORK[s.stopType] ? ` · ${WORK[s.stopType]}` : ''}`, address: s.address, detail: s.detailAddress, contactName: s.contactName, contactPhone: s.contactPhone, timeLabel: '경유 예정', at: s.scheduledAt, memo: s.memo })),
    { key: 'delivery', role: 'DELIVERY', who: '하차 담당자', label: '최종 하차지', address: data.deliveryAddress, detail: data.deliveryDetailAddress, contactName: data.deliveryContactName, contactPhone: data.deliveryContactPhone, timeLabel: round ? '납품 예정' : '하차 기한', at: round ? data.deliveryAt : data.deliveryDueAt, memo: data.deliveryMemo },
    ...(round ? [{ key: 'return', role: 'RETURN', who: '상차 담당자', label: '복귀지 (출발지)', address: data.pickupAddress, detail: data.pickupDetailAddress, contactName: data.pickupContactName, contactPhone: data.pickupContactPhone, timeLabel: '복귀 기한', at: data.deliveryDueAt, memo: data.pickupMemo }] : []),
  ]
}

/** 지점 진행이 있으면 그 줄들 (도착 · 완료 · 인수자 포함) */
const WHO = { PICKUP: '상차 담당자', STOP: '대표 담당자', DELIVERY: '하차 담당자', RETURN: '상차 담당자' }
// 경유지는 순서대로 "경유지 1 · 2 · 3" (요청 내용으로 그릴 때와 같은 이름)
const visitPoints = (visits) => {
  let k = 0
  return visits.map((v) => visitPoint(v, v.visitRole === 'STOP' ? ++k : null))
}
const visitPoint = (v, seq) => ({
  key: `v${v.executionId}`, role: v.visitRole, who: WHO[v.visitRole] ?? '담당자', label: `${v.visitRoleLabel}${seq ? ` ${seq}` : ''}${v.stopTypeLabel ? ` · ${v.stopTypeLabel}` : ''}`,
  address: v.address, detail: v.detailAddress, contactName: v.contactName, contactPhone: v.contactPhone, timeLabel: '예정', at: v.scheduledAt, memo: v.planMemo, run: v,
})

export default function RouteCard({ data, now, visits, error, delay = 3, onDeliveryTimeChange }) {
  const points = visits?.length ? visitPoints(visits) : plannedPoints(data)
  const accepted = !!data.assignment?.acceptedAt
  return (
    <section aria-labelledby="route-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <CardHead id="route-h" title="경로" right={<span className="inline-flex h-[26px] items-center rounded-md bg-gray-100 px-2 text-[14px] font-semibold text-gray-700">지점 {points.length}곳</span>} />
      <div className="px-5 pb-4 pt-2">
        <DeliveryTimeEditor key={`${data.shipmentId}:${data.deliveryAt}`} data={data} onSaved={onDeliveryTimeChange} />
        <Alert live className="mb-2">{error}</Alert>
        <ol>
          {points.map((p, i) => {
            const [mark, tone] = MARK[p.role] ?? MARK.STOP
            return (
              <li key={p.key} className={`grid grid-cols-[24px_minmax(0,1fr)] gap-3 py-3 ${i ? 'border-t border-gray-100' : 'pt-1'}`}>
                <span aria-hidden="true" className={`grid h-6 w-6 place-items-center rounded-md text-[14px] font-bold text-white ${tone}`}>{mark}</span>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] leading-5 text-gray-600">{p.label}{p.at && ` · ${p.timeLabel} ${whenMs(toMs(p.at), now)}`}</p>
                      <p className="break-words text-[16px] font-semibold leading-6 text-gray-900">{p.address || '—'}</p>
                      <p className="text-[14px] leading-5 text-gray-600">{p.detail || '상세 주소 —'}</p>
                    </div>
                    {p.address && (
                      <a href={`https://map.kakao.com/link/search/${encodeURIComponent(p.address)}`} target="_blank" rel="noreferrer" aria-label={`${p.address} 길찾기 (카카오맵, 새 창)`} className={`shrink-0 ${officeBtn('outline')}`}>
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z" /></svg>
                        길찾기
                      </a>
                    )}
                  </div>
                  {/* 담당자: 화주 자신이 적은 연락처라 늘 보임. 기사님께는 수락한 뒤에 전달 */}
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[15px] leading-[22px] text-gray-800">
                    <span className="text-[14px] text-gray-600">{p.who}</span>
                    <span>{p.contactName || '—'}</span>
                    {p.contactPhone && <a href={`tel:${p.contactPhone}`} className={`inline-flex min-h-10 items-center rounded px-1 font-semibold tabular-nums text-indigo-700 underline-offset-4 hover:underline ${FOCUS}`}>{p.contactPhone}</a>}
                    {!accepted && <span className="text-[14px] text-gray-600">기사님께는 수락한 뒤에 보여요</span>}
                  </p>
                  {p.memo && <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 text-[14px] leading-5 text-gray-700">{p.memo}</p>}
                  {p.run && <RunLine v={p.run} now={now} />}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/** 운행 진행 한 지점: 완료 · 도착 · 가는 중 + 인수자 · 실제 양 · 기사 메모 */
function RunLine({ v, now }) {
  const state = v.completedAt
    ? <p className="mt-1.5 flex items-center gap-1 text-[14px] font-semibold leading-5 text-green-700"><OfficeIcon name="check" size={16} />{shortMs(toMs(v.completedAt), now)} 완료{v.receiverName && ` · 인수자 ${v.receiverName}`}</p>
    : v.arrivedAt
      ? <p className="mt-1.5 text-[14px] font-semibold leading-5 text-blue-700">{shortMs(toMs(v.arrivedAt), now)} 도착 · 작업 중</p>
      : v.current ? <p className="mt-1.5 text-[14px] font-semibold leading-5 text-blue-700">가는 중</p> : null
  const done = v.cargo?.filter((c) => c.doneQuantity != null) ?? []
  return (
    <>
      {state}
      {done.map((c) => (
        <p key={`${c.cargoItemId}-${c.operationType}`} className="text-[14px] leading-5 text-gray-700">
          {c.operationLabel} {c.name} {num(c.doneQuantity)} {packagingLabel(c.quantityUnit)} · {num(c.doneWeightKg, 'kg')}
          {(c.doneQuantity !== c.plannedQuantity || Number(c.doneWeightKg) !== Number(c.plannedWeightKg)) && <span className="font-semibold text-amber-800"> (계획 {num(c.plannedQuantity)} {packagingLabel(c.quantityUnit)})</span>}
        </p>
      ))}
      {v.memo && <p className="text-[14px] leading-5 text-gray-700">기사 메모: {v.memo}</p>}
    </>
  )
}
