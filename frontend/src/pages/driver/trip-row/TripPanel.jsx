/*
 * 운송 목록 판: 1px 먹색 테두리 · 모서리 없음. 640px 이상은 먹색 머리 줄(neutral-800 · 흰 글자 16px 700)
 * 휴대폰은 화면 끝까지(-mx-4) · 위아래 선만 · 머리 줄 없음 (요청 찾기 목록과 같음)
 * 머리 줄 칸은 TripRow 와 같은 격자: 1024px 이상 [내용 | 금액 220px | 버튼 236px], 그 밖 [내용 | 금액]
 * actions=false: 버튼 칸이 없는 판 (정산) → 1024px 이상도 [내용 | 금액 220px]
 * 나머지 props(ref · role · aria-* · tabIndex)는 바깥 칸에 그대로 (쪽 이동 뒤 포커스 받는 곳)
 */
export function TripPanel({ left, right, actions = true, className = '', children, ...props }) {
  return (
    <div className={`-mx-4 scroll-mt-20 rounded-none border-y border-neutral-900 bg-white outline-none sm:mx-0 sm:border ${className}`} {...props}>
      <div aria-hidden="true" className={`hidden h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 bg-neutral-800 px-5 text-[16px] font-bold leading-6 text-white sm:grid ${actions ? 'xl:grid-cols-[minmax(0,1fr)_220px_236px]' : 'xl:grid-cols-[minmax(0,1fr)_220px]'}`}>
        <span className="truncate">{left}</span>
        <span className="text-right">{right}</span>
        {actions && <span className="hidden lg:block" />}
      </div>
      {children}
    </div>
  )
}

/** 줄 목록: 1px neutral-300 괘선 */
export function TripList({ children }) {
  return <ul className="divide-y divide-neutral-300">{children}</ul>
}
