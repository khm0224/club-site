/*
 * 합계 노란 상자 (요청 찾기 미리보기의 운송비 상자와 같은 모양): 2칸, 이름 17px 800 · 금액 32px 900 red-700 (640px 미만 24px)
 * 640px 이상: 두 칸 나란히 (사이 2px 먹색 선)
 * 640px 미만: 두 칸을 위아래로, 칸마다 이름 왼쪽 · 금액 오른쪽 한 줄 → 8 ~ 9자리 금액도 줄바꿈 없이 들어감
 * SumCell note: 14px 보조 줄 (640px 미만 숨김) / action: 늘 보이는 버튼 칸 (예: 다시 계산) / cellRef: 포커스 받을 칸
 */
export function SumBox({ label, className = '', busy, children }) {
  return (
    <section
      aria-label={label}
      aria-busy={busy || undefined}
      className={`grid rounded-none border-2 border-neutral-900 bg-yellow-50 [&>*+*]:border-t-2 [&>*+*]:border-neutral-900 sm:grid-cols-2 sm:[&>*+*]:border-l-2 sm:[&>*+*]:border-t-0 ${className}`}
    >
      {children}
    </section>
  )
}

export function SumCell({ label, value, note, action, cellRef }) {
  return (
    <div className="min-w-0 px-4 py-3 sm:px-5 sm:py-4">
      <div ref={cellRef} tabIndex={cellRef ? -1 : undefined} className="flex flex-wrap items-baseline justify-between gap-x-3 outline-none sm:block">
        <p className="text-[17px] font-extrabold leading-6 text-neutral-900">{label}</p>
        <p className="whitespace-nowrap text-[24px] font-black leading-8 tabular-nums text-red-700 sm:mt-1.5 sm:text-[32px] sm:leading-9">{value}</p>
        {note && <p className="mt-1 hidden text-[14px] font-bold leading-5 text-neutral-600 sm:block">{note}</p>}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
