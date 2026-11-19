import { Link } from 'react-router-dom'
import { FOCUS_IN } from '../../../components/common/ui'
import { num, perKm, won } from '../../../utils/format'
import RouteLabel from './RouteLabel'
import TagLine from './TagLine'
import { fromOf, isSoon, toOf, whenParts } from './requestText'

/*
 * 요청 찾기 목록 한 줄
 *   PC 1280px 이상(wide): 줄 = 버튼(aria-pressed) → 오른쪽 미리보기를 바꿈. 고른 줄은 indigo-50 + 왼쪽 4px 잉크 막대
 *   그보다 좁으면: 줄 전체 = 상세(/driver/open/:id) 링크
 *   640px 미만(휴대폰): 상 · 하를 두 줄로, 운송비 · km당은 그 오른쪽. 시각 줄 · 태그 줄은 폭 전체
 * state: 'applied'(검토 중으로 지원함) · 'gone'(지원했더니 마감, 흐리게) · null / fit: 페이지 fitOf 결과
 */
export default function RequestRow({ r, fit, state, now, wide, selected = false, striped = false, onSelect }) {
  const unit = perKm(r.estimatedFare, r.distanceKm)
  const when = whenParts(r)
  const status = state === 'gone'
    ? { text: '이미 마감된 요청이에요', cls: 'font-semibold text-slate-800' }
    : state === 'applied'
      ? { text: '지원함 · 검토 중', cls: 'font-bold text-indigo-700' }
      : fit?.state === 'vehicle'
        ? { text: '맞는 차 없음', cls: 'text-slate-600' }
        : null
  const bg = selected ? 'bg-indigo-50' : state === 'gone' ? 'bg-slate-50' : striped ? 'bg-slate-50 hover:bg-slate-100' : 'bg-white hover:bg-slate-50'

  const body = (
    <span className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:gap-x-4 ${state === 'gone' ? 'grayscale' : ''}`}>
      {/* 경로: 휴대폰 두 줄 · 그 밖 한 줄 */}
      <span className="block min-w-0 sm:hidden"><RouteLabel from={fromOf(r)} to={toOf(r)} stacked /></span>
      <span className="hidden min-w-0 sm:block"><RouteLabel from={fromOf(r)} to={toOf(r)} /></span>

      {/* 운송비 · km당 (+ PC 는 상태 글자) */}
      <span className="block whitespace-nowrap text-right tabular-nums sm:row-span-2">
        <span className="block text-[22px] font-bold leading-7 text-indigo-700">{won(r.estimatedFare)}</span>
        {unit && <span className="block text-[14px] font-semibold leading-5 text-slate-700 sm:mt-0.5">km당 {num(unit)}원</span>}
        {status && <span className={`mt-2 hidden text-[14px] leading-5 sm:block ${status.cls}`}>{status.text}</span>}
      </span>

      {/* 시각 줄 · 태그 줄 */}
      <span className="col-span-2 block min-w-0 sm:col-span-1">
        <span className="mt-1 block text-[16px] leading-[22px] tabular-nums text-slate-900">
          {[when.pickup && <b key="p" className="font-semibold">{when.pickup}</b>, when.due, when.km].filter(Boolean).reduce((acc, part, i) => (i ? [...acc, ' · ', part] : [part]), [])}
        </span>
        <TagLine r={r} soon={isSoon(r, now)} status={status && <span className={`inline-flex h-7 items-center text-[14px] leading-5 sm:hidden ${status.cls}`}>{status.text}</span>} />
      </span>
    </span>
  )

  const cls = `relative block w-full px-4 py-3 text-left sm:px-5 sm:py-4 ${bg} ${FOCUS_IN} ${selected ? 'before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-indigo-700' : ''}`
  if (wide) {
    return <button type="button" aria-pressed={selected} onClick={() => onSelect?.(r.shipmentId)} className={`${cls} cursor-pointer`}>{body}</button>
  }
  return <Link to={`/driver/open/${r.shipmentId}`} className={cls}>{body}</Link>
}
