// 신고 상태 칩 (관리자 목록 · 상세): 점 색 + 서버 statusLabel (접수 · 검토 중 · 처리함 · 기각)
const DOT = { RECEIVED: 'bg-amber-500', IN_REVIEW: 'bg-indigo-500', ACTION_TAKEN: 'bg-emerald-500', DISMISSED: 'bg-slate-400' }

export default function ReportStatusChip({ status, label }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-[13.5px] font-semibold leading-none text-slate-800">
      <span className={`h-2 w-2 rounded-full ${DOT[status] ?? 'bg-slate-400'}`} aria-hidden="true" />
      {label ?? status}
    </span>
  )
}
