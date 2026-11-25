import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { FoldIcon } from '../common/consoleIcons'

/*
 * 사이드바 로고 아래 "내 계정" — 평소엔 한 줄(이니셜 · 이름 · 소속/역할)만, 누르면 아래로 펼침
 * 펼친 판: 이메일 · (인증 전이면) 인증하기 · [내 정보] [로그아웃]
 * 펼친 판은 버튼 바로 아래에 붙어서(테두리 이어짐) 위에서 아래로 부드럽게 펼쳐짐 (index.css account-drop)
 * 바깥을 누르거나 Esc, 다른 화면으로 가면 닫힘. 인증 전이면 이니셜에 주황 점
 * skin="office": 화주 사무용 (3차 시안 화주틀 1번) — 회색 · 역할 14px · 펼친 판 글자 14px · 단추 40px. 기본값은 기사 화면 그대로
 * skin="console": 기사 사이드바 (D-04, 작은모양_통일 규칙) — neutral · 글자 14px 이상 · 단추 48px 네모 · 그림자 없음
 *   펼침 움직임(account-drop) · 화살표 돌기 없음: 화살표는 바로 ▴ 로 바뀜. 판 모서리는 사이드바 예외(규칙 3)라 둥근 그대로
 * meTo 없음(관리자 틀): [내 정보] 없이 [로그아웃] 한 칸만 (폭 전체). 화주 · 기사는 늘 meTo 를 넘겨 그대로
 */
const SKIN = {
  default: {
    wrap: 'relative mb-6',
    btnOpen: 'rounded-t-lg rounded-b-none border-slate-300 border-b-slate-100 bg-white',
    btnClosed: 'rounded-lg border-slate-200 bg-white hover:bg-slate-50',
    avatar: 'bg-slate-900',
    name: 'block truncate text-[15px] font-bold leading-tight text-slate-900',
    suffix: 'font-semibold text-slate-600',
    role: 'mt-0.5 block truncate text-[14px] leading-tight text-slate-500',
    chevron: 'text-slate-400',
    panel: 'rounded-b-lg border border-t-0 border-slate-300 bg-white px-3 pb-3 pt-2.5 shadow-[0_12px_24px_-8px_rgba(15,23,42,0.18)]',
    email: 'truncate text-[14px] text-slate-500',
    verify: 'mt-1.5 inline-flex items-center gap-1.5 rounded text-[14px] font-semibold text-amber-700 hover:underline',
    two: 'mt-3 grid grid-cols-2 gap-1.5',
    me: 'inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white text-[14px] font-semibold text-slate-700 hover:bg-slate-50',
    out: 'inline-flex h-9 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white text-[14px] font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700',
    outIcon: 14,
  },
  console: {
    wrap: 'relative mb-6',
    btnOpen: 'rounded-t-lg rounded-b-none border-neutral-900 border-b-neutral-300 bg-white',
    btnClosed: 'rounded-lg border-neutral-300 bg-white hover:bg-neutral-100',
    avatar: 'bg-neutral-900',
    name: 'block truncate text-[16px] font-extrabold leading-6 text-neutral-900',
    suffix: 'font-bold text-neutral-600',
    role: 'block truncate text-[14px] font-semibold leading-5 text-neutral-600',
    chevron: 'text-neutral-900',
    panel: 'rounded-b-lg border border-t-0 border-neutral-900 bg-white px-3 pb-3 pt-2.5',
    email: 'truncate text-[14px] font-semibold leading-5 text-neutral-600',
    verify: 'mt-1 inline-flex min-h-12 items-center gap-1.5 rounded-none text-[15px] font-extrabold text-amber-800 underline underline-offset-4',
    two: 'mt-2 grid grid-cols-2 gap-1.5',
    me: 'inline-flex h-12 items-center justify-center rounded-none border border-neutral-300 bg-white px-1.5 text-[15px] font-bold text-neutral-900 transition-colors hover:border-neutral-900 motion-reduce:transition-none',
    out: 'inline-flex h-12 items-center justify-center gap-1 whitespace-nowrap rounded-none border border-neutral-300 bg-white px-1.5 text-[15px] font-bold text-neutral-900 transition-colors hover:border-red-700 hover:text-red-700 motion-reduce:transition-none',
    outIcon: 16,
  },
  office: {
    wrap: 'relative mb-4',
    btnOpen: 'rounded-t-[10px] rounded-b-none border-gray-300 border-b-gray-100 bg-white',
    btnClosed: 'rounded-[10px] border-gray-200 bg-white hover:bg-gray-50',
    avatar: 'bg-gray-900',
    name: 'block truncate text-[15px] font-semibold leading-[22px] text-gray-900',
    suffix: 'font-semibold text-gray-600',
    role: 'block truncate text-[14px] leading-5 text-gray-600',
    chevron: 'text-gray-500',
    panel: 'rounded-b-[10px] border border-t-0 border-gray-300 bg-white px-3 pb-3 pt-2.5 shadow-[0_12px_24px_-8px_rgba(16,24,40,0.18)]',
    email: 'truncate text-[14px] leading-5 text-gray-600',
    verify: 'mt-1 inline-flex min-h-10 items-center gap-1.5 rounded text-[14px] font-semibold text-amber-800 hover:underline hover:underline-offset-4',
    two: 'mt-2 grid grid-cols-2 gap-1.5',
    me: 'inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-1.5 text-[14px] font-semibold text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-gray-50',
    out: 'inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-1.5 text-[14px] font-semibold text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-red-300 hover:bg-red-50 hover:text-red-700',
    outIcon: 16,
  },
}

export default function AccountCard({ name, suffix = '', role, email, meTo, verifyTo, verified, onLogout, skin = 'default' }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const { pathname, search } = useLocation()
  const c = SKIN[skin] ?? SKIN.default
  const con = skin === 'console'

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
    <div ref={box} className={c.wrap}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="account-menu"
        className={`relative z-40 flex w-full items-center gap-3 border px-2.5 py-2 text-left ${con ? 'transition-colors' : 'transition-[border-radius,background-color]'} duration-150 motion-reduce:transition-none ${FOCUS} ${
          open ? c.btnOpen : c.btnClosed
        }`}
      >
        <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ${c.avatar} text-[15px] font-bold text-white`} aria-hidden="true">
          {(name ?? '?').slice(0, 1)}
          {verified === false && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-amber-500" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={c.name}>
            {name}{suffix && <span className={c.suffix}> {suffix}</span>}
          </span>
          <span className={c.role}>{role}</span>
        </span>
        {con
          ? <FoldIcon open={open} size={16} className={c.chevron} />
          : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${c.chevron} transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>}
      </button>

      {open && (
        <div id="account-menu" className={`${con ? '' : 'account-drop '}absolute inset-x-0 top-full z-30 -mt-px ${c.panel}`}>
          {email && <p className={c.email} title={email}>{email}</p>}
          {verified === false && (
            <Link to={verifyTo} className={`${c.verify} ${FOCUS}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              인증 전 · 인증하기
            </Link>
          )}
          <div className={meTo ? c.two : c.two.replace('grid-cols-2', 'grid-cols-1')}>
            {meTo && <Link to={meTo} className={`${c.me} ${FOCUS}`}>내 정보</Link>}
            <button type="button" onClick={onLogout} className={`${c.out} ${FOCUS}`}>
              <svg viewBox="0 0 24 24" width={c.outIcon} height={c.outIcon} fill="none" stroke="currentColor" strokeWidth={con ? 3 : 2.2} strokeLinecap={con ? 'square' : 'round'} strokeLinejoin={con ? 'miter' : 'round'} aria-hidden="true"><path d="M15 17l5-5-5-5M20 12H9M12 21H5a1 1 0 01-1-1V4a1 1 0 011-1h7" /></svg>
              로그아웃
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
