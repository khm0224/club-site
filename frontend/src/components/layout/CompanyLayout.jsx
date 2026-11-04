import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { FOCUS, Loading, Logo } from '../common/ui'

/*
 * 화주 화면 틀 (design.md 4.5)
 * 화주 = 사무실 PC에서 여러 운송을 맡기고 챙기는 담당자.
 * - 가장 자주 하는 일(운송 요청하기)을 사이드바 맨 위 버튼으로 항상 보이게
 * - 메뉴는 채운 색 대신 옅은 바탕 + 왼쪽 막대로 지금 위치만 표시 (색은 버튼 하나에만)
 */
const MENU = [
  { to: '/company', label: '대시보드', end: true, icon: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z' },
  { to: '/company/requests', label: '요청 목록', end: true, icon: 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01' },
  { to: '/company/me', label: '내 정보', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
]

export default function CompanyLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const onLogout = () => { dispatch(logout()); navigate('/') }

  const nav = (
    <nav aria-label="화주 메뉴" className="flex flex-col gap-0.5">
      {MENU.map((m) => (
        <NavLink
          key={m.to}
          to={m.to}
          end={m.end}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
              isActive ? 'bg-slate-100 text-slate-900 before:absolute before:inset-y-2.5 before:-left-3 before:w-[3px] before:rounded-full before:bg-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`
          }
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
          {m.label}
        </NavLink>
      ))}
    </nav>
  )

  const newBtn = (
    <Link
      to="/company/requests/new"
      onClick={() => setOpen(false)}
      className={`flex h-11 items-center justify-center gap-2 rounded-lg bg-indigo-700 text-[15px] font-semibold text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 motion-reduce:transition-none ${FOCUS}`}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      운송 요청하기
    </Link>
  )

  return (
    <div className="min-h-screen bg-page lg:flex">
      {/* PC 사이드바 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-5 py-6 lg:flex">
        <Link to="/company" className={`mb-7 self-start rounded-md ${FOCUS}`}><Logo /></Link>
        {newBtn}
        <div className="mt-6">{nav}</div>
        <div className="mt-auto border-t border-slate-100 pt-4">
          <p className="truncate text-[15px] font-semibold text-slate-900">{user?.name}</p>
          <p className="truncate text-[13px] text-slate-600">{user?.email}</p>
          <button type="button" onClick={onLogout} className={`mt-3 rounded text-[14px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>로그아웃</button>
        </div>
      </aside>

      {/* 휴대폰·태블릿 상단바 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-white px-4 shadow-[0_1px_0_rgba(15,23,42,0.08)] lg:hidden">
        <Link to="/company" className={`rounded-md ${FOCUS}`}><Logo /></Link>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`rounded-lg p-2 text-slate-700 hover:bg-slate-100 ${FOCUS}`} aria-label="메뉴">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
        </button>
      </header>
      {open && (
        <div className="sticky top-14 z-10 space-y-4 border-b border-slate-200 bg-white px-4 py-4 lg:hidden">
          {newBtn}
          <div className="pl-3">{nav}</div>
          <button type="button" onClick={onLogout} className={`h-11 w-full rounded-lg px-3 text-left text-[15px] font-semibold text-slate-600 hover:bg-slate-50 ${FOCUS}`}>로그아웃</button>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">
          {/* 화면을 옮길 때 사이드바는 그대로 두고 본문만 불러오기 표시 */}
          <Suspense fallback={<Loading />}><Outlet /></Suspense>
        </div>
      </main>
    </div>
  )
}
