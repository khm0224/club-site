import { Link } from 'react-router-dom'
import { FOCUS_IN } from '../../../components/common/ui'
import { Icon } from '../../../components/common/consoleIcons'
import { won } from '../../../utils/format'
import { RESET_BANNER_ON_REFRESH } from './urgentBannerDismissal'
import { dayTime, fromOf, toOf, vehicleText } from './requestText'

export default function UrgentBanner({ r, wide, selected, state, onSelect, onDismiss }) {
  const content = <>
    <span className="shrink-0 border border-amber-200 bg-white px-2 py-1 text-[14px] font-black text-amber-800">끌어올린 요청</span>
    <span className="min-w-0 flex-1 basis-[180px]">
      <span className="block text-[16px] font-black text-neutral-900">{fromOf(r)} → {toOf(r)}</span>
      <span className="block text-[14px] font-bold text-neutral-600">{dayTime(r.pickupAt)} 상차 · {vehicleText(r)}{state === 'applied' ? ' · 지원함' : ''}</span>
    </span>
    <span className="ml-auto whitespace-nowrap text-[20px] font-black tabular-nums text-amber-700">{won(r.estimatedFare)}</span>
  </>
  const cls = `flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-left hover:bg-amber-100/60 ${FOCUS_IN}`
  return (
    <aside aria-label="끌어올린 요청" className={`flex items-stretch border-b border-amber-200 shadow-sm ${selected ? 'bg-amber-100' : 'bg-amber-50'}`}>
      {wide
        ? <button type="button" aria-pressed={selected} onClick={() => onSelect(r.shipmentId)} className={cls}>{content}</button>
        : <Link to={`/driver/open/${r.shipmentId}`} className={cls}>{content}</Link>}
      <button type="button" aria-label={RESET_BANNER_ON_REFRESH ? "끌어올린 요청 숨기기" : "끌어올린 요청 30분간 숨기기"} title={RESET_BANNER_ON_REFRESH ? "새로고침 전까지 숨기기" : "30분간 숨기기"} onClick={onDismiss}
        className={`flex w-11 shrink-0 items-center justify-center border-l border-amber-200 text-neutral-600 hover:bg-amber-100 hover:text-neutral-900 ${FOCUS_IN}`}>
        <Icon name="x" size={18} />
      </button>
    </aside>
  )
}
