import { FOCUS } from '../../../components/common/ui'

/**
 * 운송 화면 머리: 제목 26px 900 + "N건" 18px 800 + 설명 한 줄 16px 600 (640px 미만은 설명 숨김). 아이콘 타일 없음
 * count: null 이면 건수 숨김 (불러오는 중 · 다른 상태 목록) / right: 오른쪽 링크 등
 * headingRef: 제목으로 포커스를 옮겨야 할 때만 (그때만 tabIndex=-1 + 포커스 표시, ui.jsx PageHead 와 같음)
 */
export default function TripHead({ title, count, desc, right, headingRef }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={`flex flex-wrap items-baseline gap-x-3 text-[26px] font-black leading-[34px] text-neutral-900 ${headingRef ? `rounded-none ${FOCUS}` : ''}`}>
          {title}
          {count != null && <span className="text-[18px] font-extrabold leading-7 tabular-nums text-neutral-600">{count}건</span>}
        </h1>
        {desc && <p className="mt-1 hidden text-[16px] font-semibold leading-6 text-neutral-600 sm:block">{desc}</p>}
      </div>
      {right}
    </div>
  )
}
