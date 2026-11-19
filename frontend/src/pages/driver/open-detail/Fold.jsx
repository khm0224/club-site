import { useId, useState } from 'react'
import { FOCUS_IN } from '../../../components/common/ui'

/*
 * 펼치기 한 칸 (시안 "펼치기 규칙")
 * - 줄 전체가 하나의 버튼 (높이 64px 이상). 제목 20px 900 + 요약 한 줄 16px 700 + 오른쪽 40px 네모 화살표
 * - 열림 · 닫힘은 aria-expanded, 내용 칸은 aria-controls 로 이어 줌. 닫히면 내용 칸에 hidden
 * - 화살표는 0.2초 한 번 돌고, 움직임 줄이기면 돌지 않음
 * - 펼친 상태는 기억하지 않음 (처음 값 defaultOpen)
 * variant: section(왼쪽 판, 위에 회색 선) · box(지원 조건, 검은 테두리 상자)
 * ref: 버튼에 붙음 (철회 뒤 포커스 자리로 씀)
 */
export default function Fold({ title, summary, defaultOpen = false, variant = 'section', ref, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const bodyId = useId()
  const box = variant === 'box'
  return (
    <div className={box ? 'rounded-none border border-neutral-900' : 'border-t border-neutral-300'}>
      <h2>
        <button
          ref={ref}
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
          className={`grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_40px] items-center gap-3 rounded-none text-left hover:bg-neutral-100 ${box ? 'min-h-[60px] px-3.5 py-2.5' : 'min-h-16 px-4 py-3 sm:px-6'} ${FOCUS_IN}`}
        >
          <span className="min-w-0">
            <span className={`block font-black text-neutral-900 ${box ? 'text-[18px] leading-7' : 'text-[19px] leading-7 sm:text-[20px]'}`}>{title}</span>
            {summary && <span className="mt-0.5 block text-[16px] font-bold leading-[22px] tabular-nums text-neutral-700">{summary}</span>}
          </span>
          <span aria-hidden="true" className={`grid h-10 w-10 place-items-center rounded-none border-2 border-neutral-900 bg-white text-neutral-900 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square"><path d="M6 9l6 6 6-6" /></svg>
          </span>
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className={box ? 'px-3.5 pb-3' : 'px-4 pb-4 pt-1 sm:px-6 sm:pb-5'}>
        {children}
      </div>
    </div>
  )
}
