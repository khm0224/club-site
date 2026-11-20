import { Suspense, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe, logoutMe } from '../../api/userApi'
import { FOCUS, Loading, Logo, StatusIcon } from '../common/ui'
import { STATUS_COLOR } from '../../utils/format'
import { VerifyBanner } from '../verification/VerifyParts'
import { needsReverify } from '../verification/useLayoutMe'
import AccountCard from './AccountCard'
import ErrorBoundary from '../common/ErrorBoundary'
import NotificationBell from '../notification/NotificationBell'
import SuspensionBanner from '../report/SuspensionBanner'
import { useSuspension } from '../report/useSuspension'

/*
 * 화주 화면 틀 (design.md 4.5)
 * 화주 = 사무실 PC에서 여러 운송을 맡기고 챙기는 담당자.
 * - 가장 자주 하는 일(운송 요청하기)을 사이드바 맨 위 버튼으로 항상 보이게
 * - 메뉴를 묶음(홈 / 운송 관리 / 회사 정보 / 계정)으로 나눠, 상태별 목록으로 바로 들어가게
 * - 현재 위치는 옅은 바탕 + 왼쪽 막대 (색은 버튼 하나에만)
 */
const ICON = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10',
  list: 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01',
  me: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  members: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3.5 3.5 0 100-7M19 14.5A7 7 0 0122 21',
  recurring: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
  report: 'M5 21V4M5 4h11l-2 4 2 4H5',
  vehicle: 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4',
  company: 'M4 21V3h12v18M16 9h4v12M2 21h20M8 7h4M8 11h4M8 15h4',
}
const GROUPS = [
  { title: null, items: [{ to: '/company', label: '홈', icon: ICON.home }] },
  {
    title: '운송 관리',
    items: [
      { to: '/company/requests', label: '전체 요청', icon: ICON.list },
      { to: '/company/requests?status=REQUESTED', label: '배차 대기', status: 'REQUESTED' },
      { to: '/company/requests?status=ASSIGNED', label: '배차됨', status: 'ASSIGNED' },
      { to: '/company/requests?status=PICKED_UP', label: '운송 중', status: 'PICKED_UP', statusIcon: 'IN_TRANSIT' },
      { to: '/company/requests?status=DELIVERED', label: '하차 완료', status: 'DELIVERED' },
      { to: '/company/requests?status=COMPLETED', label: '완료 내역', status: 'COMPLETED' },
      { to: '/company/requests?status=CANCELLED', label: '취소 내역', status: 'CANCELLED' },
      { to: '/company/recurring', label: '정기 배송', icon: ICON.recurring },
    ],
  },
  {
    title: '회사',
    items: [
      { to: '/company/info', label: '회사 정보', icon: ICON.company },
      { to: '/company/members', label: '소속 기사', icon: ICON.members },
      { to: '/company/vehicles', label: '회사 차량 등록', icon: ICON.vehicle },
    ],
  },
  {
    title: '계정',
    items: [
      { to: '/company/reports', label: '신고 · 제재', icon: ICON.report },
      { to: '/company/me', label: '내 정보', icon: ICON.me },
    ],
  },
]
// 상태 아이콘은 평소 회색, 마우스를 올리면 상태색 (Tailwind가 찾을 수 있게 글자 그대로).
const HOVER_COLOR = {
  REQUESTED: 'group-hover:text-amber-600', ASSIGNED: 'group-hover:text-indigo-600', IN_TRANSIT: 'group-hover:text-sky-600',
  DELIVERED: 'group-hover:text-teal-600', COMPLETED: 'group-hover:text-emerald-600', CANCELLED: 'group-hover:text-slate-600',
}
const STATUS_ITEMS = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED']

// 본문 폭: 사무용으로 바꾼 화면만 최대 1600px 가운데 (기사 화면 B 와 같은 규칙). 정확히 이 경로만 (?status= 는 경로가 아니라 같이 들어감)
// 홈 · 요청 목록 · 요청 상세(/company/requests/숫자). 나머지(요청 등록 · 정기 배송 설정 등)는 지금처럼 1480px 왼쪽 붙임
const WIDE_PATHS = ['/company', '/company/requests']
const isWide = (pathname) => WIDE_PATHS.includes(pathname) || /^\/company\/requests\/\d+$/.test(pathname)

/** 주소(+?status=)로 지금 메뉴인지 판단 */
function isActive(to, { pathname, search }) {
  const [path, query] = to.split('?')
  const status = new URLSearchParams(search).get('status')
  if (query) return pathname === path && `status=${status}` === query
  if (path === '/company/requests') {
    // 상세 화면도 "전체 요청" 아래로 본다. 상태 메뉴에 있는 상태로 걸러 볼 땐 그 메뉴가 켜짐.
    if (pathname === '/company/requests') return !STATUS_ITEMS.includes(status)
    return pathname.startsWith('/company/requests/') && pathname !== '/company/requests/new'
  }
  if (path === '/company/vehicles') return pathname === path || pathname.startsWith(`${path}/`)
  return pathname === path
}

export default function CompanyLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname } = location
  const [open, setOpen] = useState(false)
  const suspension = useSuspension() // 일시 정지 중이면 맨 위 안내 띠 (3차 C1)

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })

  const nav = (
    <nav aria-label="화주 메뉴" className="flex flex-col gap-5">
      {GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.title && <p className="mb-1.5 px-3 text-[13px] font-semibold text-slate-600">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((m) => {
              const on = isActive(m.to, location)
              return (
                <li key={m.to}>
                  <Link
                    to={m.to}
                    onClick={() => setOpen(false)}
                    aria-current={on ? 'page' : undefined}
                    className={`si-hover group relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                      on ? 'bg-slate-100 text-slate-900 before:absolute before:inset-y-2.5 before:-left-3 before:w-[3px] before:rounded-full before:bg-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {m.icon
                      ? <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
                      : <StatusIcon status={m.statusIcon ?? m.status} className={`h-5 w-5 transition-colors ${on ? STATUS_COLOR[m.statusIcon ?? m.status] : `text-slate-400 ${HOVER_COLOR[m.statusIcon ?? m.status]}`}`} animate />}
                    {m.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )

  // 인증 전 · 본인인증만 풀림이면 버튼은 그대로 두되 자물쇠 + 아래 한 줄 안내 (눌러도 등록 화면에서 인증 안내가 나옴)
  const locked = me != null && (me.verificationStatus !== 'APPROVED' || needsReverify(me))
  const newBtn = (
    <div>
      <Link
        to="/company/requests/new"
        onClick={() => setOpen(false)}
        className={`flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
          locked ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900'
        }`}
      >
        {locked ? (
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        )}
        운송 요청하기
      </Link>
      {locked && (
        <Link to="/company/verify" onClick={() => setOpen(false)} className={`mt-1.5 block rounded text-center text-[13px] font-semibold text-amber-700 hover:underline ${FOCUS}`}>
          인증 후 이용할 수 있어요
        </Link>
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-page lg:flex">
      {/* PC 사이드바 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white px-5 py-6 lg:flex">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/company" className={`rounded-md ${FOCUS}`}><Logo /></Link>
          <NotificationBell screen="desktop" role="COMPANY" />
        </div>
        <AccountCard
          name={user?.name}
          role={me?.company?.companyName ? `${me.company.companyName} · 화주` : '화주'}
          email={user?.email}
          meTo="/company/me"
          verifyTo="/company/verify"
          verified={me ? me.verificationStatus === 'APPROVED' : undefined}
          onLogout={onLogout}
        />
        {newBtn}
        <div className="mt-6">{nav}</div>
      </aside>

      {/* 휴대폰·태블릿 상단바 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-white px-4 shadow-[0_1px_0_rgba(15,23,42,0.08)] lg:hidden">
        <Link to="/company" className={`rounded-md ${FOCUS}`}><Logo /></Link>
        <div className="flex items-center gap-1">
          <NotificationBell screen="mobile" role="COMPANY" />
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`rounded-lg p-2 text-slate-700 hover:bg-slate-100 ${FOCUS}`} aria-label="메뉴">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
          </button>
        </div>
      </header>
      {open && (
        <div className="sticky top-14 z-10 max-h-[calc(100vh-3.5rem)] space-y-4 overflow-y-auto border-b border-slate-200 bg-white px-4 py-4 lg:hidden">
          {newBtn}
          <div className="pl-3">{nav}</div>
          <button type="button" onClick={onLogout} className={`h-11 w-full rounded-lg px-3 text-left text-[15px] font-semibold text-slate-600 hover:bg-slate-50 ${FOCUS}`}>로그아웃</button>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 xl:px-10">
        {/* 가운데 정렬 대신 사이드바에 붙여 왼쪽부터 (넓은 화면에서 양옆이 비지 않게) */}
        <div className={isWide(pathname) ? 'mx-auto max-w-[1600px]' : 'max-w-[1480px]'}>
          {suspension && pathname !== '/company/reports' && <SuspensionBanner suspension={suspension} role="COMPANY" to="/company/reports" />}
          {/* 인증 전이면 맨 위 안내 띠 (인증 화면 자신에서는 숨김) */}
          {me && me.verificationStatus !== 'APPROVED' && pathname !== '/company/verify' && (
            <VerifyBanner status={me.verificationStatus} to="/company/verify" what="운송 요청을 등록" />
          )}
          {/* 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀린 경우 (회사 화주) */}
          {needsReverify(me) && pathname !== '/company/verify' && <VerifyBanner reverify to="/company/verify" what="운송 요청을 등록" />}
          {/* 화면을 옮길 때 사이드바는 그대로 두고 본문만 불러오기 표시 */}
          {/* 본문에서 에러가 나도 메뉴는 그대로, 본문만 휴게소 안내 (화면을 옮기면 다시 그림) */}
          <ErrorBoundary key={pathname} home="/company"><Suspense fallback={<Loading />}><Outlet context={{ me, reloadMe }} /></Suspense></ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
