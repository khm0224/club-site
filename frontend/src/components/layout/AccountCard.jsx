import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'

/*
 * 사이드바 로고 바로 아래 "내 계정" 카드 — 누가 로그인했는지 바로 보이게
 * 이니셜 · 이름(+호칭) · 소속/역할 · 이메일, 아래 [내 정보] [로그아웃]
 * 인증 전이면 이름 옆에 주황 점 + "인증 전" (눌러서 인증 화면으로)
 */
export default function AccountCard({ name, suffix = '', role, email, meTo, verifyTo, verified, onLogout }) {
  return (
    <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-900 text-[16px] font-bold text-white" aria-hidden="true">
          {(name ?? '?').slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold text-slate-900">{name}{suffix && <span className="font-semibold text-slate-600"> {suffix}</span>}</p>
          <p className="truncate text-[13px] text-slate-500">{role}</p>
        </div>
      </div>
      {email && <p className="mt-2 truncate text-[13px] text-slate-500" title={email}>{email}</p>}
      {verified === false && (
        <Link to={verifyTo} className={`mt-2 inline-flex items-center gap-1.5 rounded text-[13px] font-semibold text-amber-700 hover:underline ${FOCUS}`}>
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
  )
}
