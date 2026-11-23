import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { getMe, logoutMe } from '../../api/userApi'
import { getSummary } from '../../api/requestApi'
import { FOCUS, Loading, Logo } from '../common/ui'
import { VerifyBanner } from '../verification/VerifyParts'
import { needsReverify } from '../verification/useLayoutMe'
import { STATUS_TONE, officeBtn } from '../company/office'
import { Tick } from '../company/OfficeParts'
import AccountCard from './AccountCard'
import ErrorBoundary from '../common/ErrorBoundary'
import NotificationBell from '../notification/NotificationBell'
import SuspensionBanner from '../report/SuspensionBanner'
import { useSuspension } from '../report/useSuspension'

/*
 * 화주 화면 틀 (design.md 4.5 · 3차 시안 화주틀 — 홈 · 목록 · 상세와 같은 사무용 겉모양)
 * 화주 = 사무실 PC에서 여러 운송을 맡기고 챙기는 담당자.
 * - 가장 자주 하는 일(운송 요청하기)을 사이드바 맨 위 버튼으로 항상 보이게
 * - 메뉴를 묶음(홈 / 운송 관리 / 회사 / 계정)으로 나눠, 상태별 목록으로 바로 들어가게
 * - 현재 위치는 옅은 회색 바탕 + 굵게 + 진한 글자 · 아이콘 (색은 버튼 하나에만)
 * - 상태 메뉴: 상태 6색 점(office STATUS_TONE) + 건수(getSummary, 0 이면 숨김). 하차 완료가 있으면 보라 알약 (완료 확인할 일)
 * - 휴대폰 · 태블릿(lg 미만): 위쪽 막대 56px + 왼쪽에서 들어오는 서랍(300px, 바탕 흐림)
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
      { to: '/company/requests?status=PICKED_UP', label: '운송 중', status: 'PICKED_UP' },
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
const STATUS_ITEMS = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED']
// 사이드바 건수: getSummary() 의 이 네 칸만 (완료 · 취소는 건수 없음)
const COUNT_KEY = { REQUESTED: 'requested', ASSIGNED: 'assigned', PICKED_UP: 'pickedUp', DELIVERED: 'delivered' }
const COUNT_POLL_MS = 60000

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

const EASE = 'transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none'
const ITEM = `relative flex h-10 items-center gap-2.5 rounded-lg pl-3 pr-2.5 text-[15px] ${EASE} ${FOCUS}`
// 지금 메뉴 (사이드바 · 서랍 같이): 옅은 회색 바탕 + 굵게(700) + 진한 글자 · 아이콘(gray-900). 옆 색 막대는 두지 않음
const ITEM_ON = 'bg-gray-100 font-bold text-gray-900'
const ITEM_OFF = 'font-semibold text-gray-600 hover:bg-gray-50 hover:text-gray-900'
const ICON_BTN = `grid h-10 w-10 place-items-center rounded-lg ${EASE} ${FOCUS}`
const LOGOUT_ICON = 'M15 17l5-5-5-5M20 12H9M12 21H5a1 1 0 01-1-1V4a1 1 0 011-1h7'

/** 메뉴 (사이드바 · 서랍 같이). onNavigate = 서랍이면 닫기 */
function CompanyNav({ location, counts, onNavigate }) {
  return (
    <nav aria-label="화주 메뉴" className="flex flex-col gap-4">
      {GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.title && <p className="mb-1 px-3 text-[14px] font-semibold leading-5 text-gray-600">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((m) => {
              const on = isActive(m.to, location)
              const n = COUNT_KEY[m.status] ? counts?.[COUNT_KEY[m.status]] : null
              return (
                <li key={m.to}>
                  <Link to={m.to} onClick={onNavigate} aria-current={on ? 'page' : undefined} className={`${ITEM} ${on ? ITEM_ON : ITEM_OFF}`}>
                    {m.icon ? (
                      <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${on ? 'text-gray-900' : 'text-gray-500'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
                    ) : (
                      <span className="grid w-5 shrink-0 place-items-center" aria-hidden="true"><span className={`h-2 w-2 rounded-full ${STATUS_TONE[m.status].dot}`} /></span>
                    )}
                    <span className="min-w-0 flex-1 truncate">{m.label}</span>
                    {n > 0 && (
                      <span className={`ml-auto shrink-0 text-[14px] tabular-nums leading-5 ${m.status === 'DELIVERED' ? 'inline-flex h-[22px] min-w-6 items-center justify-center rounded-full bg-violet-50 px-[7px] font-bold text-violet-700' : 'font-semibold text-gray-600'}`}>
                        <Tick value={n} /><span className="sr-only">건</span>
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/** 운송 요청하기 (44px). 인증 전 · 본인인증만 풀림이면 회색 + 자물쇠 + 아래 한 줄 안내 (눌러도 등록 화면에서 인증 안내가 나옴) */
function NewRequest({ locked, onNavigate }) {
  return (
    <div>
      <Link
        to="/company/requests/new"
        onClick={onNavigate}
        className={locked
          ? `${officeBtn('locked', 'lg')} w-full`
          : `${officeBtn('primary', 'lg')} w-full`}
      >
        {locked ? (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        )}
        운송 요청하기
      </Link>
      {locked && (
        <Link to="/company/verify" onClick={onNavigate} className={`mt-1 flex min-h-10 items-center justify-center rounded text-[14px] font-semibold text-amber-800 hover:underline hover:underline-offset-4 ${FOCUS}`}>
          인증 후 이용할 수 있어요
        </Link>
      )}
    </div>
  )
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * 휴대폰 · 태블릿 메뉴 서랍 (role=dialog, aria-modal)
 * 열리면 첫 메뉴로 포커스 · Tab 은 서랍 안에서만 돎 · Esc · 바탕 · 닫기 · 메뉴(링크) 누르면 닫힘 → 메뉴 단추로 포커스 · 뒤 화면 스크롤 막음
 */
function MenuDrawer({ onClose, returnRef, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const back = returnRef.current
    el.querySelector('nav a')?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const inside = el.contains(document.activeElement)
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      back?.focus()
    }
  }, [onClose, returnRef])

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="co-drawer-bg-in absolute inset-0 bg-gray-900/40" onClick={onClose} aria-hidden="true" />
      <div ref={ref} id="company-menu" role="dialog" aria-modal="true" aria-label="메뉴" className="co-drawer-in absolute inset-y-0 left-0 flex w-[300px] max-w-[85%] flex-col overflow-y-auto bg-white px-4 pb-5 pt-3 shadow-[8px_0_24px_rgba(16,24,40,0.12)]">
        {children}
      </div>
    </div>
  )
}

export default function CompanyLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname, search } = location
  const [open, setOpen] = useState(false)
  const closeMenu = useCallback(() => setOpen(false), [])
  const menuBtn = useRef(null)
  const suspension = useSuspension() // 일시 정지 중이면 맨 위 안내 띠 (3차 C1)

  // 인증 상태는 쿠키가 아니라 매번 서버에서 (인증 직후 바로 바뀌어야 함). 페이지는 useLayoutMe() 로 받음
  const [me, setMe] = useState(undefined)
  const reloadMe = () => getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch(() => setMe(null))
  }, [])

  // 사이드바 상태 건수 (getSummary 그대로, API 변경 없음). null = 아직 · 실패 → 건수만 숨김 (메뉴는 그대로)
  // 늦게 온 이전 응답은 버림. 페이지는 outlet context 의 refreshCounts() 로 바로 다시 부름 (취소 · 선정 · 직접 배차 · 배차 취소 · 완료 확인 뒤)
  const [counts, setCounts] = useState(null)
  const countSeq = useRef(0)
  const refreshCounts = useCallback(() => {
    const seq = ++countSeq.current
    getSummary()
      .then((res) => { if (seq === countSeq.current) setCounts(res.data ?? null) })
      .catch(() => { if (seq === countSeq.current) setCounts(null) })
  }, [])
  // 처음 + 화면을 옮길 때
  useEffect(() => { refreshCounts() }, [pathname, search, refreshCounts])
  // 1분마다 (탭이 안 보이면 쉼) + 탭으로 돌아왔을 때
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) refreshCounts() }, COUNT_POLL_MS)
    const onVisible = () => { if (!document.hidden) refreshCounts() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [refreshCounts])

  // 서랍이 열린 채 창이 lg 이상으로 넓어지면 닫음 (lg 에서는 서랍이 안 보이는데 스크롤이 막힌 채 남지 않게)
  useEffect(() => {
    if (!open) return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => { if (mq.matches) setOpen(false) }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [open])

  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })

  // 인증 전 · 본인인증만 풀림이면 요청 버튼 잠금 (버튼은 그대로 두고 자물쇠 + 한 줄 안내)
  const locked = me != null && (me.verificationStatus !== 'APPROVED' || needsReverify(me))
  const role = me?.company?.companyName ? `${me.company.companyName} · 화주` : '화주'
  const verified = me ? me.verificationStatus === 'APPROVED' : undefined

  return (
    <div className="min-h-screen bg-page lg:flex">
      {/* PC 사이드바 (240px). 낮은 창(1280×720)에서는 사이드바 안에서 스크롤 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-white px-4 py-5 lg:flex">
        <div className="mb-4 flex items-center justify-between gap-2 pl-1">
          <Link to="/company" className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
          <NotificationBell screen="desktop" role="COMPANY" size="office" />
        </div>
        <AccountCard
          skin="office"
          name={user?.name}
          role={role}
          email={user?.email}
          meTo="/company/me"
          verifyTo="/company/verify"
          verified={verified}
          onLogout={onLogout}
        />
        <NewRequest locked={locked} />
        <div className="mt-5"><CompanyNav location={location} counts={counts} /></div>
      </aside>

      {/* 휴대폰 · 태블릿 위쪽 막대 56px: 로고 · 알림 종 · 메뉴 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-gray-200 bg-white pl-4 pr-2 lg:hidden">
        <Link to="/company" className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
        <div className="flex items-center gap-1">
          <NotificationBell screen="mobile" role="COMPANY" size="office" />
          <button
            ref={menuBtn}
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls={open ? 'company-menu' : undefined}
            aria-haspopup="dialog"
            aria-label="메뉴"
            className={`${ICON_BTN} text-gray-700 hover:bg-gray-100`}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </header>
      {open && (
        <MenuDrawer onClose={closeMenu} returnRef={menuBtn}>
          <div className="flex items-center justify-between gap-2 pl-1">
            <Link to="/company" onClick={closeMenu} className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기" className={`${ICON_BTN} text-gray-600 hover:bg-gray-100 hover:text-gray-900`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {/* 계정 한 줄 (인증 전이면 이니셜에 주황 점) */}
          <div className="mt-3 flex items-center gap-2.5 rounded-[10px] border border-gray-200 p-2.5">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-900 text-[15px] font-bold text-white" aria-hidden="true">
              {(user?.name ?? '?').slice(0, 1)}
              {verified === false && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-amber-500" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-[22px] text-gray-900">{user?.name}</span>
              <span className="block truncate text-[14px] leading-5 text-gray-600">{role}{verified === false && <span className="sr-only"> · 인증 전</span>}</span>
            </span>
          </div>
          <div className="mt-4"><NewRequest locked={locked} onNavigate={closeMenu} /></div>
          <div className="mt-5"><CompanyNav location={location} counts={counts} onNavigate={closeMenu} /></div>
          <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
            <Link to="/company/me" onClick={closeMenu} className={officeBtn('outline', 'md')}>내 정보</Link>
            <button type="button" onClick={onLogout} className={officeBtn('outline', 'md')}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={LOGOUT_ICON} /></svg>
              로그아웃
            </button>
          </div>
        </MenuDrawer>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 xl:px-10">
        {/* 가운데 정렬 대신 사이드바에 붙여 왼쪽부터 (넓은 화면에서 양옆이 비지 않게) */}
        <div className={isWide(pathname) ? 'mx-auto max-w-[1600px]' : 'max-w-[1480px]'}>
          {suspension && pathname !== '/company/reports' && <SuspensionBanner skin="office" suspension={suspension} role="COMPANY" to="/company/reports" />}
          {/* 인증 전이면 맨 위 안내 띠 (인증 화면 자신에서는 숨김) */}
          {me && me.verificationStatus !== 'APPROVED' && pathname !== '/company/verify' && (
            <VerifyBanner skin="office" status={me.verificationStatus} to="/company/verify" what="운송 요청을 등록" />
          )}
          {/* 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀린 경우 (회사 화주) */}
          {needsReverify(me) && pathname !== '/company/verify' && <VerifyBanner skin="office" reverify to="/company/verify" what="운송 요청을 등록" />}
          {/* 화면을 옮길 때 사이드바는 그대로 두고 본문만 불러오기 표시 */}
          {/* 본문에서 에러가 나도 메뉴는 그대로, 본문만 휴게소 안내 (화면을 옮기면 다시 그림) */}
          <ErrorBoundary key={pathname} home="/company"><Suspense fallback={<Loading />}><Outlet context={{ me, reloadMe, refreshCounts }} /></Suspense></ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
