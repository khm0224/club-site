import { FOCUS, Plate } from '../../../components/common/ui'
import AssignmentDecision from '../../../components/driver/AssignmentDecision'
import { agoText, areaShort, deadlinePassed, untilText, won } from '../../../utils/format'
import RouteLabel from '../open-list/RouteLabel'
import { dayTime } from '../open-list/requestText'
import { TripList, TripPanel } from '../trip-row/TripPanel'
import { dueClass } from '../trip-row/tripStyle'

/*
 * 수락 대기 (P3-5): 내 지원 · 받은 제안과 같은 운송 줄 모양 (TripPanel 판 · 빨간 운송비 · [거절] [배차 수락] 48px)
 *   버튼 칸: TripRow 버튼 칸과 같음 — 640px 이상 236px 칸(1024px 미만은 오른쪽 정렬)을 반반, 휴대폰은 줄 폭 전체를 반반 (AssignmentDecision layout="stack")
 * 줄: 어디서 온 배차 · 회사 · ○분 전 / 경로 / 상차 시각 + 번호판 / 응답 기한(1시간 안 · 지남 = 빨강)
 * 불러오기 실패: 칸 안에 한 줄 + [다시 시도] 48px (진행 중 목록은 그대로)
 * headRef: 제목(수락 · 거절 뒤 · 바로가기 포커스 자리)
 */
const SOURCE = { APPLICATION: '지원 선정', DIRECT: '회사 배차' }
const pendingHeadingId = (id) => `pending-h-${id}`

export default function PendingSection({ pending, error, retrying, onRetry, now, onDone, onBusy, headRef, className = '' }) {
  return (
    <section aria-labelledby="pending-head" className={className}>
      <h2 id="pending-head" ref={headRef} tabIndex={-1} className={`flex scroll-mt-20 items-baseline gap-2 rounded-none text-[20px] font-black leading-7 text-neutral-900 ${FOCUS}`}>
        수락 대기
        {pending.length > 0 && <span className="text-[16px] font-extrabold tabular-nums text-neutral-600">{pending.length}건</span>}
      </h2>
      {error && (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[16px] font-bold text-neutral-700">
          수락 대기 배차를 불러오지 못했어요.
          <button type="button" onClick={onRetry} aria-busy={retrying || undefined}
            className={`inline-flex h-12 items-center rounded-none font-extrabold text-neutral-900 underline underline-offset-4 aria-busy:cursor-progress ${FOCUS}`}>
            {retrying ? '불러오는 중…' : '다시 시도'}
          </button>
        </p>
      )}
      {pending.length > 0 && (
        <TripPanel left="배차" right="운송비" className="mt-2.5">
          <TripList>
            {pending.map((p) => (
              <li key={p.shipmentAssignmentId}>
                <PendingRow p={p} now={now} onDone={(result, msg) => onDone(p.shipmentAssignmentId, result, msg)}
                  onBusy={(b) => onBusy(p.shipmentAssignmentId, b)} />
              </li>
            ))}
          </TripList>
        </TripPanel>
      )}
    </section>
  )
}

/** 수락 대기 줄 하나 — TripRow 와 같은 격자 [내용 | 금액 220px | 버튼 236px], 휴대폰은 [내용 | 금액] + 버튼 줄 */
function PendingRow({ p, now, onDone, onBusy }) {
  const from = areaShort(p.pickupSido, p.pickupSigungu)
  const to = areaShort(p.deliverySido, p.deliverySigungu)
  const route = `${from} → ${to}`
  const when = agoText(p.assignedAt, now, '배차')
  return (
    <article aria-labelledby={pendingHeadingId(p.shipmentAssignmentId)}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-3 sm:gap-x-6 sm:px-5 sm:py-4 lg:grid-cols-[minmax(0,1fr)_220px_236px]">
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-[22px] text-neutral-600">
          {SOURCE[p.source] ?? '배차'}{p.companyName ? ` · ${p.companyName}` : ''}{when ? ` · ${when}` : ''}
        </p>
        <h3 id={pendingHeadingId(p.shipmentAssignmentId)} className="mt-1">
          <span className="block sm:hidden"><RouteLabel from={from} to={to} stacked /></span>
          <span className="hidden sm:block"><RouteLabel from={from} to={to} /></span>
        </h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[16px] font-extrabold leading-6 tabular-nums text-neutral-900">
          상차 {p.pickupAt ? dayTime(p.pickupAt) : '-'}
          {p.plateNumber && <Plate tone="console" number={p.plateNumber} />}
        </p>
        {/* 눈으로 보는 응답 기한 (화면 낭독기는 AssignmentDecision 의 기한 줄을 버튼 설명으로 읽음) */}
        {p.acceptDeadline && (
          <p aria-hidden="true" className={`mt-1 text-[16px] leading-6 tabular-nums ${dueClass(p.acceptDeadline, now)}`}>
            {deadlinePassed(p.acceptDeadline, now) ? '수락 기한이 지났어요' : `${untilText(p.acceptDeadline)}까지 응답`}
          </p>
        )}
      </div>
      <p className="whitespace-nowrap text-right text-[24px] font-black leading-7 tabular-nums text-red-700 sm:text-[28px] sm:leading-[30px]">{won(p.estimatedFare)}</p>
      <div className="col-span-2 mt-3 sm:w-[236px] sm:justify-self-end lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:mt-0">
        <AssignmentDecision
          layout="stack"
          assignmentId={p.shipmentAssignmentId}
          summary={{ route, pickupAt: p.pickupAt, plateNumber: p.plateNumber, fare: p.estimatedFare }}
          deadline={p.acceptDeadline}
          name={route}
          onDone={onDone}
          onBusy={onBusy}
        />
      </div>
    </article>
  )
}
