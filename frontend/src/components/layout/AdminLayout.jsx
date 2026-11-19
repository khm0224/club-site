import { Suspense } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { logoutMe } from '../../api/userApi'
import { FOCUS, Loading, Logo } from '../common/ui'
import ErrorBoundary from '../common/ErrorBoundary'

/*
 * 플랫폼 관리자 화면 틀: 위 머리줄(로고 · 메뉴 · 이름 · 로그아웃) + 본문
 * 메뉴: 신고 · 제재(3차 C1) · 정산(P6-1). 본문에서 에러가 나도 머리줄은 그대로 (화면을 옮기면 다시 그림)
 */
const MENU = [
  { to: '/admin/reports', label: '신고' },
  { to: '/admin/sanctions', label: '제재' },
  { to: '/admin/settlements', label: '정산' },
]

export default function AdminLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 sm:px-8">
        <div className="flex h-14 items-center justify-between gap-3">
          <span className="flex items-center gap-3"><Logo /><b className="text-[15px] text-slate-700">관리자</b></span>
          <span className="flex items-center gap-3 text-[14px] text-slate-600">{user?.name}
            <button type="button" onClick={onLogout} className={`rounded px-2 py-1 font-semibold hover:text-slate-900 ${FOCUS}`}>로그아웃</button>
          </span>
        </div>
        <nav aria-label="관리자 메뉴" className="-mb-px flex gap-6">
          {MENU.map((m) => (
            <NavLink key={m.to} to={m.to}
              className={({ isActive }) => `border-b-2 py-2.5 text-[15px] font-semibold ${FOCUS} ${isActive ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
              {m.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-8">
        <ErrorBoundary key={pathname} home="/admin/settlements"><Suspense fallback={<Loading />}><Outlet /></Suspense></ErrorBoundary>
      </main>
    </div>
  )
}
