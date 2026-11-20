import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe, logoutMe } from '../../api/userApi'
import { Loading, Logo, FOCUS, StatusIcon } from '../common/ui'
import { STATUS_COLOR } from '../../utils/format'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { VerifyBanner } from '../verification/VerifyParts'
import { needsReverify } from '../verification/useLayoutMe'
import AccountCard from './AccountCard'
import ErrorBoundary from '../common/ErrorBoundary'
import NotificationBell from '../notification/NotificationBell'
import SuspensionBanner from '../report/SuspensionBanner'
import { useSuspension } from '../report/useSuspension'

/*
 * 기사 화면 틀 (design.md 4.6)
 * - 기사는 운행 중 휴대폰으로 쓴다 → 휴대폰 · 태블릿: 얇은 머리줄 + 아래 탭바(엄지로 닿는 곳)
 * - PC: 화주 화면과 같은 왼쪽 사이드바 (묶음: 일감 / 기록 / 내 정보)
 *   기록 묶음에 운송 내역의 상태 필터(진행 중 · 완료 · 취소)를 메뉴로 펼침 (주소는 /driver/history?filter=)
 * - 운행 중 · 장갑 낀 손가락도 생각해서 메뉴 줄은 48px, 글자 16px
 * - 일감 묶음: 요청 찾기 → 내 지원(P3-3, /driver/applications) → 진행 중. 아래 탭바는 5칸
 */
const MENU = [
  { to: '/driver/open', label: '요청 찾기', icon: DRIVER_ICON.open, group: '일감' },
  { to: '/driver/applications', label: '내 지원', icon: DRIVER_ICON.applications, group: '일감' },
  // P5-4 정기 운송 우선 기사 제안 (받은 제안 수락 · 거절). 아래 탭바는 5칸이라 PC 사이드바에만 — 휴대폰 진입 자리는 khm 과 정할 것
  { to: '/driver/offers', label: '정기 제안', short: '제안', icon: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3', group: '일감', desktopOnly: true },
  { to: '/driver/ongoing', label: '진행 중', icon: DRIVER_ICON.ongoing, group: '일감' },
  { to: '/driver/history', label: '운송 내역', icon: DRIVER_ICON.history, group: '기록' },
  // P6-1 정산 내역: 아래 탭바는 5칸이라 PC 사이드바에만 (휴대폰은 운송 내역 화면 위 링크로)
  { to: '/driver/settlements', label: '정산 내역', icon: DRIVER_ICON.settlements, group: '기록', desktopOnly: true },
  { to: '/driver/vehicles', label: '차량 · 내 정보', short: '내 정보', icon: DRIVER_ICON.me, group: '내 정보' },
  // 3차 C1 신고 · 제재: 아래 탭바는 5칸이라 PC 사이드바에만 (휴대폰은 운송 내역의 신고 버튼 · 정지 안내 띠에서 이어짐)
  { to: '/driver/reports', label: '신고 · 제재', icon: DRIVER_ICON.report, group: '내 정보', desktopOnly: true },
]
const GROUPS = ['일감', '기록', '내 정보']
// 기록 묶음 아래 상태 메뉴 (아이콘은 평소 회색, 지금 메뉴 · 마우스 올림 때 상태색)
const HISTORY = [
  { filter: 'ACTIVE', label: '진행 중 내역', status: 'IN_TRANSIT', hover: 'group-hover:text-sky-600' },
  { filter: 'COMPLETED', label: '완료 내역', status: 'COMPLETED', hover: 'group-hover:text-emerald-600' },
  { filter: 'CANCELLED', label: '취소 내역', status: 'CANCELLED', hover: 'group-hover:text-slate-600' },
]
const ITEM = 'relative flex h-12 items-center gap-3 rounded-lg px-3 text-[16px] font-semibold transition-colors motion-reduce:transition-none'
const ON = 'bg-slate-100 text-slate-900 before:absolute before:inset-y-3 before:-left-3 before:w-[3px] before:rounded-full before:bg-indigo-700'
const OFF = 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'

export default function DriverLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })
  const { pathname, search } = useLocation()
  const filter = pathname === '/driver/history' ? new URLSearchParams(search).get('filter') : null
  const historyFilter = HISTORY.some((h) => h.filter === filter) ? filter : null
  const suspension = useSuspension() // 일시 정지 중이면 맨 위 안내 띠 (3차 C1)

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  return (
    <div className="min-h-screen bg-page pb-24 lg:flex lg:pb-0">
      {/* PC 사이드바 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white px-5 py-6 lg:flex">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/driver/open" className={`rounded-md ${FOCUS}`}><Logo /></Link>
          <NotificationBell screen="desktop" role="DRIVER" />
        </div>
        <AccountCard
          name={user?.name}
          suffix="기사님"
          role="화물 기사"
          email={user?.email}
          meTo="/driver/vehicles?tab=info"
          verifyTo="/driver/verify"
          verified={me ? me.verificationStatus === 'APPROVED' : undefined}
          onLogout={onLogout}
        />
        <nav aria-label="기사 메뉴" className="flex flex-col gap-5">
          {GROUPS.map((g) => (
            <div key={g}>
              <p className="mb-1.5 px-3 text-[13px] font-semibold text-slate-600">{g}</p>
              <ul className="flex flex-col gap-0.5">
                {MENU.filter((m) => m.group === g).map((m) => (
                  <li key={m.to}>
                    <NavLink
                      to={m.to}
                      className={({ isActive }) => `${ITEM} ${FOCUS} ${isActive && !(m.to === '/driver/history' && historyFilter) ? ON : OFF}`}
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
                      {m.to === '/driver/history' ? '전체 내역' : m.label}
                    </NavLink>
                  </li>
                ))}
                {g === '기록' && HISTORY.map((h) => {
                  const on = historyFilter === h.filter
                  return (
                    <li key={h.filter}>
                      <Link to={`/driver/history?filter=${h.filter}`} aria-current={on ? 'page' : undefined} className={`si-hover group ${ITEM} ${FOCUS} ${on ? ON : OFF}`}>
                        <StatusIcon status={h.status} className={`h-5 w-5 transition-colors ${on ? STATUS_COLOR[h.status] : `text-slate-400 ${h.hover}`}`} animate />
                        {h.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      {/* 휴대폰 · 태블릿 머리줄 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-white px-4 shadow-[0_1px_0_rgba(15,23,42,0.08)] lg:hidden">
        <Link to="/driver/open" className={`rounded-md ${FOCUS}`}><Logo /></Link>
        <div className="flex items-center gap-3 text-[14px]">
          <span className="hidden text-slate-600 sm:inline"><b className="font-semibold text-slate-900">{user?.name}</b> 기사님</span>
          <NotificationBell screen="mobile" role="DRIVER" />
          <button type="button" onClick={onLogout} className={`rounded-lg px-2 py-1.5 font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>로그아웃</button>
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-8 pt-5 sm:px-8 sm:pt-8 xl:px-10">
        <div className="mx-auto max-w-[1600px]">
          {suspension && pathname !== '/driver/reports' && <SuspensionBanner suspension={suspension} role="DRIVER" to="/driver/reports" />}
          {/* 인증 전이면 맨 위 안내 띠 (인증 화면 자신에서는 숨김) */}
          {me && me.verificationStatus !== 'APPROVED' && pathname !== '/driver/verify' && (
            <VerifyBanner status={me.verificationStatus} to="/driver/verify" what="차량을 등록하고 요청에 지원" />
          )}
          {/* 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀린 경우 */}
          {needsReverify(me) && pathname !== '/driver/verify' && <VerifyBanner reverify to="/driver/verify" what="요청에 지원 · 수락" />}
          {/* 화면을 옮길 때 메뉴는 그대로 두고 본문만 불러오기 표시 */}
          {/* 본문에서 에러가 나도 메뉴는 그대로, 본문만 휴게소 안내 (화면을 옮기면 다시 그림) */}
          <ErrorBoundary key={pathname} home="/driver/open"><Suspense fallback={<Loading />}><Outlet context={{ me, reloadMe }} /></Suspense></ErrorBoundary>
        </div>
      </main>

      {/* 휴대폰 아래 탭바: 높이 64px, 지금 화면은 잉크색 + 위쪽 막대 */}
      <nav aria-label="기사 아래 메뉴" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MENU.filter((m) => !m.desktopOnly).map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            className={({ isActive }) =>
              `relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold ${FOCUS} ${
                isActive ? 'text-indigo-700 before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:rounded-full before:bg-indigo-700' : 'text-slate-600'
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
