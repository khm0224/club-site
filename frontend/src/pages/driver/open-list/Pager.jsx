import { FOCUS_IN } from '../../../components/common/ui'
import { Icon } from '../../../components/common/consoleIcons'

/*
 * 목록 판 아래 쪽 이동 — 버튼 48px (ui.jsx Pagination 은 40px). 쪽 번호 고르는 방식은 Pagination 과 같음
 * 지금은 이 화면 전용. 나중에 ui.jsx 로 옮김 (D-26)
 */
export default function Pager({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null
  const start = Math.max(0, page - 3)
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).slice(start, start + 5)
  const btn = `grid h-12 w-12 place-items-center rounded-none text-[16px] font-bold tabular-nums ${FOCUS_IN}`
  return (
    <nav aria-label="쪽 이동" className="flex h-16 items-center justify-center gap-1 border-t border-neutral-300 bg-white">
      <button type="button" aria-label="이전 쪽" disabled={page <= 1} onClick={() => onChange(page - 1)} className={`${btn} text-neutral-900 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-400 disabled:hover:bg-transparent`}><Icon name="left" /></button>
      {pages.map((p) => (
        <button key={p} type="button" aria-label={`${p}쪽`} aria-current={p === page ? 'page' : undefined} onClick={() => onChange(p)}
          className={`${btn} ${p === page ? 'bg-neutral-900 text-white' : 'text-neutral-900 hover:bg-neutral-100'}`}>{p}</button>
      ))}
      <button type="button" aria-label="다음 쪽" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className={`${btn} text-neutral-900 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-400 disabled:hover:bg-transparent`}><Icon name="right" /></button>
    </nav>
  )
}
