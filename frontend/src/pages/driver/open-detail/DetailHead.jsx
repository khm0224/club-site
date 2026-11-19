import { num, driveTime, pickupPassed, pickupSoon } from '../../../utils/format'
import RouteLabel from '../open-list/RouteLabel'
import { Tag } from '../open-list/TagLine'
import { dayTime, fromOf, toOf } from '../open-list/requestText'
import StatusBox from '../trip-row/StatusBox'
import { basicTags, cautionTags, estimatedArrival } from './plan'

/*
 * 요청 상세 왼쪽 판 윗부분 (늘 보이는 것: 고르는 데 필요한 값)
 * 화주 · 요청번호 → 경로 제목(h1) → 상태 네모 · 상차 임박 · 경유 · km · 시간 → 주의 / 기본 태그 → 시각 3칸 → 요청 사항 → 연락처 잠금
 * status: { tone, text } 상태 네모 / titleRef: 다시 불러온 뒤 포커스 자리
 */
export default function DetailHead({ data, status, titleRef }) {
  const caution = cautionTags(data)
  const basic = basicTags(data)
  const soon = pickupSoon(data.status, data.pickupAt)
  const late = soon && pickupPassed(data.pickupAt)
  const summary = [
    data.stops?.length > 0 ? `경유 ${num(data.stops.length)}곳` : null,
    data.distanceKm != null ? num(data.distanceKm, 'km') : null,
    driveTime(data.distanceKm),
  ].filter(Boolean).join(' · ')

  return (
    <>
      <p className="text-[15px] font-bold leading-6 tabular-nums text-neutral-600">{data.companyName ?? '화주'} · 요청번호 {data.shipmentId}</p>
      <h1 ref={titleRef} tabIndex={-1} className="mt-1.5 rounded-none outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
        <RouteLabel from={fromOf(data)} to={toOf(data)} size="title" />
        <span className="sr-only"> 요청</span>
      </h1>

      <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <StatusBox tone={status.tone}>{status.text}</StatusBox>
        {/* 상차 3시간 안 (지난 것 포함, pickupSoon 규칙 그대로). 지났으면 "상차 시각 지남" */}
        {soon && <span className={`text-[16px] font-black leading-6 ${late ? 'text-neutral-700' : 'text-amber-800'}`}>{late ? '상차 시각 지남' : '상차 임박'}</span>}
        {summary && <span className="text-[17px] font-extrabold leading-6 tabular-nums text-neutral-700">{summary}</span>}
      </p>

      {caution.length > 0 && <TagRow label="주의" tags={caution} />}
      <TagRow label="기본" tags={basic} />

      {/* 시각 3칸 (휴대폰: 2 + 1) */}
      <dl className="mt-4 grid grid-cols-2 rounded-none border border-neutral-900 tabular-nums sm:grid-cols-3">
        <Time label="상차 예정">{dayTime(data.pickupAt) ?? '—'}</Time>
        <Time label="도착 예상 (약)" className="border-l border-neutral-900">{estimatedArrival(data.pickupAt, data.distanceKm)}</Time>
        <Time label="하차 기한" className="col-span-2 border-t border-neutral-900 sm:col-span-1 sm:border-l sm:border-t-0" none={!data.deliveryDueAt}>
          {dayTime(data.deliveryDueAt) ?? '기한 없음'}
        </Time>
      </dl>

      {data.notes && (
        // 한 줄만 (전체는 ▾ 조건)
        <p className="mt-3 line-clamp-1 border-l-4 border-neutral-900 bg-neutral-100 px-3 py-2.5 text-[17px] font-extrabold leading-6 text-neutral-900">
          <span className="mr-2 font-bold text-neutral-600">요청 사항</span>
          {data.notes}
        </p>
      )}

      <p className="mt-2.5 flex items-center gap-2 text-[15px] font-bold leading-6 text-neutral-600">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="shrink-0"><rect x="5" y="11" width="14" height="10" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        상 · 하차지 담당자 연락처는 배차를 수락한 뒤에 보여요
      </p>
    </>
  )
}

// 태그 줄: 왼쪽 44px 작은 이름(15px 700 neutral-600) + 태그 (open-list Tag, 옅은 회색 칸)
function TagRow({ label, tags }) {
  return (
    <div className="mt-2.5 grid grid-cols-[44px_minmax(0,1fr)] items-start gap-2">
      <span className="flex h-7 items-center text-[15px] font-bold leading-5 text-neutral-600">{label}</span>
      <span className="flex flex-wrap gap-1.5 tabular-nums">
        {tags.map((t) => <Tag key={t.label} tone={t.tone} strong={t.strong} size="preview">{t.label}</Tag>)}
      </span>
    </div>
  )
}

function Time({ label, none = false, className = '', children }) {
  return (
    <div className={`min-w-0 px-3 py-2.5 sm:px-4 sm:py-3 ${className}`}>
      <dt className="text-[15px] font-bold leading-5 text-neutral-600">{label}</dt>
      <dd className={`mt-0.5 text-[18px] font-black leading-7 sm:text-[20px] ${none ? 'text-neutral-600' : 'text-neutral-900'}`}>{children}</dd>
    </div>
  )
}
