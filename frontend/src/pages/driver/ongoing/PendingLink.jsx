import { FOCUS } from '../../../components/common/ui'
import { toMs } from '../../../utils/format'
import { dayTime } from '../open-list/requestText'

/*
 * 운행 카드가 있을 때만 맨 위: 주황 한 줄 "수락 대기 N건 · 오늘 15:40까지 응답 ↓"
 * 누르면 카드 아래 수락 대기 제목으로 포커스 (+ 그 자리로 스크롤). 넓은 화면에서도 720px 까지 (카드 할 일 칸과 같은 폭)
 */
export default function PendingLink({ pending, onGo }) {
  const first = pending
    .map((p) => p.acceptDeadline)
    .filter((s) => toMs(s) != null)
    .sort((a, b) => toMs(a) - toMs(b))[0]
  return (
    <button type="button" onClick={onGo}
      className={`mt-4 flex min-h-12 w-full max-w-[720px] items-center justify-between gap-3 rounded-none border-2 border-current bg-white px-3.5 py-2 text-left text-[16px] font-black leading-6 text-amber-800 hover:bg-amber-50 ${FOCUS}`}>
      <span className="min-w-0 tabular-nums">수락 대기 {pending.length}건{first ? ` · ${dayTime(first)}까지 응답` : ''}</span>
      <span aria-hidden="true" className="text-[18px]">↓</span>
    </button>
  )
}
