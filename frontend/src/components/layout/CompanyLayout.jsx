import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe } from '../../api/userApi'
import { Logo } from '../common/ui'
import { VerifyBanner } from '../verification/VerifyParts'

// 회사(화주) 화면: 왼쪽 사이드바 + 본문. 모바일에서는 위쪽 메뉴 버튼으로 엽니다.
const MENU = [
  { to: '/company', label: '대시보드', end: true, icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { to: '/company/requests/new', label: '운송 요청', icon: 'M12 5v14M5 12h14' },
  { to: '/company/requests', label: '요청 목록', end: true, icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/company/me', label: '내 정보', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
]

export default function CompanyLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  const onLogout = () => { dispatch(logout()); navigate('/') }

  const nav = (
    <nav className="flex flex-col gap-1">
      {MENU.map((m) => (
        <NavLink key={m.to} to={m.to} end={m.end} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors motion-reduce:transition-none ${isActive ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={m.icon} /></svg>
          {m.label}
        </NavLink>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen lg:flex">
      {/* 데스크톱 사이드바 */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-5 lg:flex">
        <div className="mb-8 px-1"><Logo /></div>
        {nav}
        <div className="mt-auto rounded-2xl bg-slate-50 p-4">
          <p className="text-xs text-slate-500">화주 계정</p>
          <p className="truncate font-semibold">{user?.name}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
          <button onClick={onLogout} className="mt-3 text-xs font-semibold text-slate-500 hover:text-rose-600">로그아웃</button>
        </div>
      </aside>

      {/* 모바일 상단바 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <Logo />
        <button onClick={() => setOpen(!open)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="메뉴">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
        </button>
      </header>
      {open && (
        <div className="sticky top-14 z-10 border-b border-slate-200 bg-white p-4 lg:hidden">
          {nav}
          <button onClick={onLogout} className="mt-2 w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-slate-500 hover:bg-slate-100">로그아웃</button>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">
          {me && me.verificationStatus !== 'APPROVED' && pathname !== '/company/verify' && (
            <VerifyBanner status={me.verificationStatus} to="/company/verify" what="운송 요청을 등록" />
          )}
          <Outlet context={{ me, reloadMe }} />
        </div>
      </main>
    </div>
  )
}
