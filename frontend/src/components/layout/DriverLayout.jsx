import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe, logoutMe } from '../../api/userApi'
import { Loading, Logo, FOCUS, StatusIcon } from '../common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { VerifyBanner } from '../verification/VerifyParts'
import { needsReverify } from '../verification/useLayoutMe'
import AccountCard from './AccountCard'
import ErrorBoundary from '../common/ErrorBoundary'
import NotificationBell from '../notification/NotificationBell'
import SuspensionBanner from '../report/SuspensionBanner'
import { useSuspension } from '../report/useSuspension'
import { useDriverCounts, useTabDots } from './useDriverCounts'

/*
 * 기사 화면 틀 (design.md 4.6)
 * - 기사는 운행 중 휴대폰으로 쓴다 → 휴대폰 · 태블릿: 얇은 머리줄 + 아래 탭바(엄지로 닿는 곳)
 * - PC: 왼쪽 사이드바 (묶음: 일감 / 기록 / 내 정보). 메뉴 오른쪽 끝에 건수 (useDriverCounts, 화주 사이드바처럼)
 *   기록 묶음에 운송 내역의 상태 필터(진행 중 · 완료 · 취소)를 메뉴로 펼침 (주소는 /driver/history?filter=)
 * - 운행 중 · 장갑 낀 손가락도 생각해서 메뉴 줄은 48px, 글자 16px
 * - 모양 (D-04, 작은모양_통일 규칙): neutral 색 · 지금 메뉴 = 검정 막대 + 굵게 · 그림 네모 끝 2.5 · 움직임 없음
 *   사이드바 · 아래 탭의 둥근 모서리는 규칙 3 예외 그대로
 * - 아래 탭바 5칸 (D-04 E안, 주소는 그대로): 요청 찾기 · 진행 중 · 내 운송 · 정산 · 내 정보
 *   숫자 대신 빨간 점: 그 탭 건수가 마지막으로 본 뒤 늘었으면 (useTabDots)
 *   내 운송 = /driver/applications 로 가고, 내 지원 · 정기 제안 · 지난 운송(/driver/history) 에서 켜짐
 *     세 화면 맨 위에 [내 지원 | 정기 제안 | 지난 운송] 링크 줄 (MyTripsNav, lg 미만만)
 *   내 정보 = /driver/vehicles 로 가고, 차량 등록 · 기사 인증 · 신고 · 제재 에서도 켜짐 (내 정보 탭에 [신고 · 제재] 줄)
 */
const MENU = [
  { to: '/driver/open', label: '요청 찾기', icon: DRIVER_ICON.open, group: '일감', count: 'open' },
  { to: '/driver/applications', label: '내 지원', icon: DRIVER_ICON.applications, group: '일감', count: 'applications' },
  // P5-4 정기 운송 우선 기사 제안 (받은 제안 수락 · 거절)
  { to: '/driver/offers', label: '정기 제안', icon: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3', group: '일감', count: 'offers', todo: true },
  { to: '/driver/ongoing', label: '진행 중', icon: DRIVER_ICON.ongoing, group: '일감', count: 'ongoing' },
  { to: '/driver/history', label: '운송 내역', icon: DRIVER_ICON.history, group: '기록' },
  { to: '/driver/settlements', label: '정산 내역', icon: DRIVER_ICON.settlements, group: '기록' },
  // 3차 C1 신고 · 제재 (차량 · 내 정보 위)
  { to: '/driver/reports', label: '신고 · 제재', icon: DRIVER_ICON.report, group: '내 정보' },
  { to: '/driver/vehicles', label: '차량 · 내 정보', icon: DRIVER_ICON.me, group: '내 정보' },
]
const GROUPS = ['일감', '기록', '내 정보']
// 기록 묶음 아래 상태 메뉴
const HISTORY = [
  { filter: 'ACTIVE', label: '진행 중 내역', status: 'IN_TRANSIT' },
  { filter: 'COMPLETED', label: '완료 내역', status: 'COMPLETED' },
  { filter: 'CANCELLED', label: '취소 내역', status: 'CANCELLED' },
]
// 아래 탭바 (D-04 E안). match: 이 주소들(아래 주소 포함)에서 켜짐
const TABS = [
  { to: '/driver/open', label: '요청 찾기', icon: DRIVER_ICON.open, match: ['/driver/open'], dot: ['open'] },
  { to: '/driver/ongoing', label: '진행 중', icon: DRIVER_ICON.ongoing, match: ['/driver/ongoing'], dot: ['ongoing'] },
  { to: '/driver/applications', label: '내 운송', icon: DRIVER_ICON.history, match: ['/driver/applications', '/driver/offers', '/driver/history'], dot: ['applications', 'offers'] },
  { to: '/driver/settlements', label: '정산', icon: DRIVER_ICON.settlements, match: ['/driver/settlements'] },
  { to: '/driver/vehicles', label: '내 정보', icon: DRIVER_ICON.me, match: ['/driver/vehicles', '/driver/verify', '/driver/reports'] },
]
const under = (pathname, base) => pathname === base || pathname.startsWith(`${base}/`)
const ITEM = 'relative flex h-12 items-center gap-3 rounded-lg px-3 text-[16px] leading-6 transition-colors motion-reduce:transition-none'
const ON = 'bg-neutral-100 font-extrabold text-neutral-900 before:absolute before:inset-y-2 before:-left-3 before:w-1 before:bg-neutral-900'
const OFF = 'font-bold text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
// 메뉴 그림: 24px 선 그림을 네모 끝 · 2.5 로 (규칙 14)
const MenuIcon = ({ d, className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true"><path d={d} /></svg>
)

// 사이드바 건수: 오른쪽 끝 회색 숫자. todo(답해야 하는 것, 정기 제안)는 검정 네모 배지. 0 · 모름이면 안 보임
function MenuCount({ n, todo = false }) {
  if (!(n > 0)) return null
  return (
    <span className={`ml-auto shrink-0 text-[14px] font-extrabold tabular-nums leading-5 ${todo ? 'inline-flex h-[22px] min-w-6 items-center justify-center bg-neutral-900 px-1.5 text-white' : 'text-neutral-600'}`}>
      {n > 999 ? '999+' : n}<span className="sr-only">건</span>
    </span>
  )
}

export default function DriverLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })
  const { pathname, search } = useLocation()
  const filter = pathname === '/driver/history' ? new URLSearchParams(search).get('filter') : null
  const historyFilter = HISTORY.some((h) => h.filter === filter) ? filter : null
  const suspension = useSuspension() // 일시 정지 중이면 맨 위 안내 띠 (3차 C1)
  // 사이드바 건수 (화주처럼) + 휴대폰 아래 탭 빨간 점 (건수가 마지막으로 본 뒤 늘었으면)
  const counts = useDriverCounts(pathname)
  const activeTab = TABS.find((t) => t.match.some((m) => under(pathname, m)))?.to
  const tabCounts = Object.fromEntries(TABS.filter((t) => t.dot).map((t) => [t.to, counts ? t.dot.reduce((a, k) => (counts[k] == null ? a : (a ?? 0) + counts[k]), null) : null]))
  const dots = useTabDots(tabCounts, activeTab)

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  return (
    <div className="min-h-screen bg-page pb-24 lg:flex lg:pb-0">
      {/* PC 사이드바 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-neutral-300 bg-white px-5 py-6 lg:flex">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/driver/open" className={`inline-flex h-12 items-center rounded-none ${FOCUS}`}><Logo /></Link>
          <NotificationBell screen="desktop" role="DRIVER" size="office" panel="console" />
        </div>
        <AccountCard
          skin="console"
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
              <p className="mb-1.5 px-3 text-[14px] font-bold leading-5 text-neutral-600">{g}</p>
              <ul className="flex flex-col gap-0.5">
                {MENU.filter((m) => m.group === g).map((m) => (
                  <li key={m.to}>
                    <NavLink
                      to={m.to}
                      className={({ isActive }) => `${ITEM} ${FOCUS} ${isActive && !(m.to === '/driver/history' && historyFilter) ? ON : OFF}`}
                    >
                      <MenuIcon d={m.icon} />
                      <span className="min-w-0 flex-1 truncate">{m.to === '/driver/history' ? '전체 내역' : m.label}</span>
                      <MenuCount n={m.count ? counts?.[m.count] : null} todo={m.todo} />
                    </NavLink>
                  </li>
                ))}
                {g === '기록' && HISTORY.map((h) => {
                  const on = historyFilter === h.filter
                  return (
                    <li key={h.filter}>
                      <Link to={`/driver/history?filter=${h.filter}`} aria-current={on ? 'page' : undefined} className={`${ITEM} ${FOCUS} ${on ? ON : OFF}`}>
                        {/* 상태 그림은 움직이지 않음 (규칙 4) */}
                        <StatusIcon status={h.status} className="h-5 w-5" />
                        <span className="min-w-0 flex-1 truncate">{h.label}</span>
                        <MenuCount n={counts?.[h.filter]} />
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
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-neutral-300 bg-white px-4 lg:hidden">
        <Link to="/driver/open" className={`inline-flex h-12 items-center rounded-none ${FOCUS}`}><Logo /></Link>
        <div className="flex items-center gap-2">
          <span className="hidden text-[15px] font-semibold text-neutral-600 sm:inline"><b className="font-extrabold text-neutral-900">{user?.name}</b> 기사님</span>
          <NotificationBell screen="mobile" role="DRIVER" size="office" panel="console" />
          <button type="button" onClick={onLogout} className={`inline-flex h-12 items-center rounded-none px-2 text-[15px] font-extrabold text-neutral-900 underline underline-offset-4 transition-colors hover:text-neutral-600 motion-reduce:transition-none ${FOCUS}`}>로그아웃</button>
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
          <ErrorBoundary key={pathname} home="/driver/open"><Suspense fallback={<Loading tone="console" />}><Outlet context={{ me, reloadMe }} /></Suspense></ErrorBoundary>
        </div>
      </main>

      {/* 휴대폰 아래 탭바: 높이 64px, 지금 칸은 검정 글자 + 위쪽 3px 검정 막대. 글자 14px */}
      <nav aria-label="기사 아래 메뉴" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-neutral-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map((t) => {
          const on = t.match.some((m) => under(pathname, m))
          return (
            <Link
              key={t.to}
              to={t.to}
              aria-current={on ? 'page' : undefined}
              className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[14px] leading-5 ${FOCUS} ${
                on ? 'font-extrabold text-neutral-900 before:absolute before:inset-x-3 before:top-0 before:h-[3px] before:bg-neutral-900' : 'font-bold text-neutral-600'
              }`}
            >
              <span className="relative">
                <MenuIcon d={t.icon} className="h-6 w-6" />
                {dots[t.to] && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" aria-hidden="true" />}
              </span>
              {t.label}
              {dots[t.to] && <span className="sr-only">, 새 소식 있음</span>}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
