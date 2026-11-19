import { tagsOf } from './requestText'

// 뜻별 색 (시안 표): 긴급 = rose 테두리 · 냉장/냉동 = 옅은 하늘 · 취급 주의 = 옅은 노랑 · 차량 = 옅은 회색 굵게 · 나머지 흰 바탕
const TONE = {
  hot: 'border-rose-700 bg-white font-bold text-rose-700',
  cold: 'border-sky-200 bg-sky-50 font-bold text-sky-800',
  care: 'border-amber-300 bg-amber-50 font-bold text-amber-800',
  veh: 'border-slate-300 bg-slate-100 font-semibold text-slate-900',
  plain: 'border-slate-300 bg-white text-slate-700',
}

/**
 * 태그 줄: 맨 앞 "상차 임박"(amber-700 글자) + 28px 태그들. 넘치면 다음 줄로 (자르거나 숨기지 않음)
 * status: 휴대폰에서 줄 끝에 붙는 "지원함 · 검토 중" 같은 글자 (PC 는 오른쪽 운송비 칸 아래)
 */
export default function TagLine({ r, soon, status }) {
  return (
    <span className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {soon && <span className="inline-flex h-7 items-center text-[14px] font-bold leading-5 text-amber-700">상차 임박</span>}
      {tagsOf(r).map((t) => (
        <span key={t.label} className={`inline-flex h-7 items-center rounded-md border px-2 text-[14px] leading-5 ${TONE[t.tone]}`}>{t.label}</span>
      ))}
      {status}
    </span>
  )
}
