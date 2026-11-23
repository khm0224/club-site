import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { dateTime } from '../../utils/format'
import { OfficeBand } from '../verification/VerifyParts'
import { officeBtn } from '../company/office'

/*
 * 일시 정지 중 맨 위 안내 띠 (3차 C1, D-19). 막히는 것은 "새 일"뿐이고 하던 운송 · 정산은 그대로라는 것을 같이 말해서
 * 운송 도중에 멈춘 줄 알고 놀라지 않게. role 에 따라 막히는 일을 구체적으로 적음
 * skin="office": 화주 사무용 띠 (옅은 빨강 판 + 경고 아이콘 + 빨강 테두리 단추, VerifyParts OfficeBand). 기본값은 기사 화면 그대로
 */
const WHAT = {
  COMPANY: '새 운송 요청 · 정기 배송 만들기 · 지원자 선정',
  DRIVER: '공고 지원 · 배차 수락 · 정기 제안 수락',
}
const WARN = 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z'

export default function SuspensionBanner({ suspension, role, to, skin = 'default' }) {
  if (skin === 'office') {
    return (
      <OfficeBand tone="red" icon={WARN} title={<>일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</>} desc={<>{WHAT[role] ?? '새 일'}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.</>}>
        <Link to={to} className={`${officeBtn('danger', 'md')} w-full sm:w-auto`}>사유 · 이의 제기 보기</Link>
      </OfficeBand>
    )
  }
  return (
    <div role="status" className="relative mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-lg border border-rose-300 bg-rose-50 py-4 pl-6 pr-4 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-rose-500 sm:pr-5">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rose-500 text-white" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5.5M12 16v.2" /></svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold text-rose-900">일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</p>
        <p className="mt-0.5 text-[15px] text-rose-800">{WHAT[role] ?? '새 일'}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
      </div>
      <Link to={to} className={`inline-flex h-11 w-full shrink-0 items-center justify-center rounded-lg bg-white px-5 text-[15px] font-bold text-rose-800 ring-1 ring-rose-300 hover:bg-rose-100 sm:w-auto ${FOCUS}`}>
        사유 · 이의 제기 보기
      </Link>
    </div>
  )
}
