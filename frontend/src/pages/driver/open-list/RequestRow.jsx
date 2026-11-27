import { Link } from 'react-router-dom'
import { FOCUS_IN } from '../../../components/common/ui'
import { num, perKm, won } from '../../../utils/format'
import RouteLabel from './RouteLabel'
import TagLine from './TagLine'
import { fromOf, isSoon, toOf, whenParts } from './requestText'

/*
 * 요청 찾기 목록 한 줄 (배차 콘솔 모양: 모서리 없음 · 900 굵기 · 운송비 빨강)
 *   PC 1280px 이상(wide): 줄 = 버튼(aria-pressed) → 오른쪽 미리보기를 바꿈. 고른 줄은 blue-50 + 왼쪽 6px 검정 막대
 *   그보다 좁으면: 줄 전체 = 상세(/driver/open/:id) 링크
 *   640px 미만(휴대폰): 상 · 하를 두 줄로, 운송비 · km당은 그 오른쪽. 시각 줄(운행 시간 뺌) · 태그 줄(한 줄 + "+n")은 폭 전체 · 위아래 12px
 * state: 'applied'(검토 중으로 지원함) · 'gone'(지원했더니 마감, 흐리게) · null / fit: 페이지 fitOf 결과
 */
export default function RequestRow({ r, fit, state, now, wide, selected = false, striped = false, compact = false, onSelect }) {
  const unit = perKm(r.estimatedFare, r.distanceKm)
  const when = whenParts(r)
  const status = state === 'gone'
    ? { text: '이미 마감된 요청이에요', cls: 'font-bold text-neutral-800' }
    : state === 'applied'
      ? { text: '지원함 · 검토 중', cls: 'font-bold text-blue-700' }
      : fit?.state === 'vehicle'
        ? { text: '맞는 차 없음', cls: 'font-bold text-neutral-600' }
        : null
  const bg = compact && state !== 'gone' ? (selected ? 'bg-amber-100' : 'bg-amber-50/70 hover:bg-amber-100') : selected ? 'bg-blue-50' : state === 'gone' ? 'bg-neutral-100' : striped ? 'bg-neutral-100 hover:bg-neutral-200' : 'bg-white hover:bg-neutral-50'

  const body = compact ? (
    <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4">
      <span className="col-span-2 inline-flex w-fit items-center gap-2 rounded border border-amber-200 bg-amber-100 px-2 py-1 text-[14px] font-black text-amber-950 sm:col-span-1">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></svg>
        오래된 요청
      </span>
      <span className="min-w-0">
        <span className="block text-[16px] font-black text-neutral-900">{fromOf(r)} → {toOf(r)}</span>
        <span className="mt-1 block text-[14px] font-bold text-neutral-600">{when.pickup} · {num(r.requiredTonnage, '톤')}{status ? ` · ${status.text}` : ''}</span>
      </span>
      <span className="whitespace-nowrap text-right text-[20px] font-black tabular-nums text-red-700 sm:text-[24px]">{won(r.estimatedFare)}</span>
    </span>
  ) : (
    <span className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:gap-x-4 ${state === 'gone' ? 'grayscale' : ''}`}>
      {/* 경로: 휴대폰 두 줄 · 그 밖 한 줄 */}
      <span className="block min-w-0 sm:hidden"><RouteLabel from={fromOf(r)} to={toOf(r)} stacked /></span>
      <span className="hidden min-w-0 sm:block"><RouteLabel from={fromOf(r)} to={toOf(r)} /></span>

      {/* 운송비 · km당 (+ PC 는 상태 글자) */}
      <span className="block whitespace-nowrap text-right tabular-nums sm:row-span-2">
        <span className="block text-[24px] font-black leading-none text-red-700 sm:text-[28px]">{won(r.estimatedFare)}</span>
        {unit && <span className="mt-2 block text-[16px] font-bold leading-5 text-neutral-900">km당 {num(unit)}원</span>}
        {status && <span className={`mt-2 hidden text-[15px] leading-5 sm:block ${status.cls}`}>{status.text}</span>}
      </span>

      {/* 시각 줄 · 태그 줄 */}
      <span className="col-span-2 block min-w-0 sm:col-span-1">
        <span className="mt-2 block border-l-2 border-neutral-400 pl-2 text-[16px] font-bold leading-[22px] tabular-nums text-neutral-700 sm:text-[17px] sm:leading-6">
          {[when.pickup, when.due, when.km].filter(Boolean).join(' · ')}
          {/* 운행 시간: 휴대폰에서는 뺌 (상세 화면에는 있음) */}
          {when.drive && <span className="hidden sm:inline"> · {when.drive}</span>}
        </span>
        <TagLine r={r} soon={isSoon(r, now)} status={status && <span className={`inline-flex h-[26px] shrink-0 items-center text-[14px] leading-5 sm:hidden ${status.cls}`}>{status.text}</span>} />
        {r.providedVehicle && <span className="mt-2 block text-[15px] font-bold text-indigo-700">회사 제공 차량 · {r.providedVehicle.plate}</span>}
      </span>
    </span>
  )

  const cls = `relative block w-full rounded-none px-4 py-3 text-left ${compact ? '' : 'sm:py-4'} ${bg} ${FOCUS_IN} ${selected ? 'before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-neutral-900' : ''}`
  if (wide) {
    return <button type="button" aria-pressed={selected} onClick={() => onSelect?.(r.shipmentId)} className={`${cls} cursor-pointer`}>{body}</button>
  }
  return <Link to={`/driver/open/${r.shipmentId}`} className={cls}>{body}</Link>
}
