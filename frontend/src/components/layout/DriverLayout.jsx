import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe } from '../../api/userApi'
import { Logo, FOCUS } from '../common/ui'
import { VerifyBanner } from '../verification/VerifyParts'

/*
 * 기사 화면 틀 (design.md 4.6)
 * - 기사는 운행 중 휴대폰으로 쓴다 → 휴대폰에서는 위는 얇은 머리줄, 메뉴는 아래 탭바(엄지로 닿는 곳)
 * - PC에서는 메인 헤더와 같은 글자 메뉴(지금 화면만 진하게 + 밑줄)
 * - 메뉴 주소와 순서는 그대로 (라우팅·백엔드 연결 변경 없음)
 */
const MENU = [
  { to: '/driver/open', label: '요청 찾기', icon: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3' },
  { to: '/driver/ongoing', label: '진행 중', icon: 'M3 7h13v10H3zM16 10h4l1 3v4h-5M7 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM18 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3z' },
  { to: '/driver/history', label: '운송 내역', icon: 'M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01' },
  { to: '/driver/vehicles', label: '차량 · 내 정보', short: '내 정보', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' },
]

export default function DriverLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const onLogout = () => { dispatch(logout()); navigate('/') }
  const { pathname } = useLocation()

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  return (
    <div className="min-h-screen bg-page pb-24 md:pb-0">
      <header className="sticky top-0 z-20 bg-white shadow-[0_1px_0_rgba(15,23,42,0.08)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 px-4 sm:px-6 md:h-16">
          <div className="flex items-center gap-10">
            <NavLink to="/driver/open" className={`rounded-md ${FOCUS}`}><Logo /></NavLink>
            <nav aria-label="기사 메뉴" className="hidden h-16 items-stretch gap-7 md:flex">
              {MENU.map((m) => (
                <NavLink
                  key={m.to}
                  to={m.to}
                  className={({ isActive }) =>
                    `relative flex items-center text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                      isActive ? 'text-slate-900 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-slate-900' : 'text-slate-500 hover:text-slate-900'
                    }`
                  }
                >
                  {m.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4 text-[14px]">
            <span className="hidden text-slate-600 sm:inline"><b className="font-semibold text-slate-900">{user?.name}</b> 기사님</span>
            <button
              type="button"
              onClick={onLogout}
              className={`rounded-lg px-2 py-1.5 font-semibold text-slate-600 transition-colors hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`}
            >
              로그아웃
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-8 pt-5 sm:px-6 sm:pt-8">
        {me && me.verificationStatus !== 'APPROVED' && pathname !== '/driver/verify' && (
          <VerifyBanner status={me.verificationStatus} to="/driver/verify" what="차량을 등록하고 요청을 수락" />
        )}
        <Outlet context={{ me, reloadMe }} />
      </main>

      {/* 휴대폰 아래 탭바: 높이 64px, 글자 12px, 지금 화면은 잉크색 + 위쪽 막대 */}
      <nav aria-label="기사 메뉴" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {MENU.map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            className={({ isActive }) =>
              `relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold ${FOCUS} ${
                isActive ? 'text-indigo-700 before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:rounded-full before:bg-indigo-700' : 'text-slate-500'
              }`
            }
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
            {m.short ?? m.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

/** 기사 화면 공통 제목 (앱 화면이라 크기는 메인보다 작게, 설명은 한 줄) */
export function DriverTitle({ title, desc, right }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.01em] text-slate-900">{title}</h1>
        {desc && <p className="mt-1 text-[15px] text-slate-600">{desc}</p>}
      </div>
      {right}
    </div>
  )
}
