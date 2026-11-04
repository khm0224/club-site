import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { Logo } from '../common/ui'

// 기사 화면: 위쪽 가로 메뉴. 모바일에서는 메뉴가 아래 탭바로 내려갑니다.
const MENU = [
  { to: '/driver/open', label: '요청 찾기', icon: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3' },
  { to: '/driver/ongoing', label: '진행 중', icon: 'M3 7h13v10H3zM16 10h4l1 3v4h-5' },
  { to: '/driver/history', label: '운송 내역', icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/driver/vehicles', label: '차량 · 내 정보', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
]

const linkCls = ({ isActive }) => `rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`

export default function DriverLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const onLogout = () => { dispatch(logout()); navigate('/') }

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <NavLink to="/driver/open"><Logo /></NavLink>
          <nav className="hidden items-center gap-1 md:flex">
            {MENU.map((m) => <NavLink key={m.to} to={m.to} className={linkCls}>{m.label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-500 sm:inline"><b className="text-slate-800">{user?.name}</b> 기사님</span>
            <button onClick={onLogout} className="rounded-lg px-2 py-1 font-semibold text-slate-500 hover:bg-slate-100 hover:text-rose-600">로그아웃</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"><Outlet /></main>

      {/* 모바일 하단 탭바 */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white md:hidden">
        {MENU.map((m) => (
          <NavLink key={m.to} to={m.to} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-indigo-700' : 'text-slate-500'}`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={m.icon} /></svg>
            {m.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
