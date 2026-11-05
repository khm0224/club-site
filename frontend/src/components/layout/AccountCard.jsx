import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FOCUS } from '../common/ui'

/*
 * 사이드바 로고 아래 "내 계정" — 평소엔 한 줄(이니셜 · 이름 · 소속/역할)만, 누르면 아래로 펼침
 * 펼친 판: 이메일 · (인증 전이면) 인증하기 · [내 정보] [로그아웃]
 * 펼친 판은 버튼 바로 아래에 붙어서(테두리 이어짐) 위에서 아래로 부드럽게 펼쳐짐 (index.css account-drop)
 * 바깥을 누르거나 Esc, 다른 화면으로 가면 닫힘. 인증 전이면 이니셜에 주황 점
 */
export default function AccountCard({ name, suffix = '', role, email, meTo, verifyTo, verified, onLogout }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const { pathname, search } = useLocation()

  // 화면을 옮기면 닫기
  const [at, setAt] = useState(pathname + search)
  if (at !== pathname + search) { setAt(pathname + search); setOpen(false) }

  // 바깥 클릭 · Esc 로 닫기
  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={box} className="relative mb-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="account-menu"
        className={`relative z-40 flex w-full items-center gap-3 border px-2.5 py-2 text-left transition-[border-radius,background-color] duration-150 motion-reduce:transition-none ${FOCUS} ${
          open ? 'rounded-t-lg rounded-b-none border-slate-300 border-b-slate-100 bg-white' : 'rounded-lg border-slate-200 bg-white hover:bg-slate-50'
        }`}
      >
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-[15px] font-bold text-white" aria-hidden="true">
          {(name ?? '?').slice(0, 1)}
          {verified === false && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-amber-500" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold leading-tight text-slate-900">
            {name}{suffix && <span className="font-semibold text-slate-600"> {suffix}</span>}
          </span>
          <span className="mt-0.5 block truncate text-[13px] leading-tight text-slate-500">{role}</span>
        </span>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div id="account-menu" className="account-drop absolute inset-x-0 top-full z-30 -mt-px rounded-b-lg border border-t-0 border-slate-300 bg-white px-3 pb-3 pt-2.5 shadow-[0_12px_24px_-8px_rgba(15,23,42,0.18)]">
          {email && <p className="truncate text-[13px] text-slate-500" title={email}>{email}</p>}
          {verified === false && (
            <Link to={verifyTo} className={`mt-1.5 inline-flex items-center gap-1.5 rounded text-[13px] font-semibold text-amber-700 hover:underline ${FOCUS}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              인증 전 · 인증하기
            </Link>
          )}
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <Link to={meTo} className={`inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 ${FOCUS}`}>내 정보</Link>
            <button type="button" onClick={onLogout} className={`inline-flex h-9 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 ${FOCUS}`}>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 17l5-5-5-5M20 12H9M12 21H5a1 1 0 01-1-1V4a1 1 0 011-1h7" /></svg>
              로그아웃
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
