/**
 * 공개 API의 기본 주소를 생략 없이 표시합니다. 별도 상세주소나 담당자 정보는 추가 공개하지 않습니다.
 * tag: 경유 태그 옆에 붙일 태그 (예: 긴급, OrderCard · OrderTable 이 넘김)
 */
export default function RouteAddress({ address, stopCount, tag = null }) {
  const words = (address ?? '—').trim().split(/\s+/)
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="break-words text-[14px] leading-relaxed text-slate-600">
        <b className="text-[15px] font-bold text-slate-900">{words.slice(0, 2).join(' ')}</b>
        {words.length > 2 && <> {words.slice(2).join(' ')}</>}
      </span>
      {stopCount > 0 && <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-violet-50 px-2 py-1 text-[14px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-100">경유 {stopCount}곳</span>}
      {tag}
    </span>
  )
}
