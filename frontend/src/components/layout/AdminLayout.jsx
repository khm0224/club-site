import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { logout } from '../../store/userSlice'
import { logoutMe } from '../../api/userApi'
import { FOCUS, Loading, Logo } from '../common/ui'
import ErrorBoundary from '../common/ErrorBoundary'
import { officeBtn } from '../company/office'
import AccountCard from './AccountCard'
import { useAdminCountsSource } from '../admin/admin'
import { ICON_BTN, ITEM, ITEM_OFF, ITEM_ON, LOGOUT_ICON, MenuDrawer } from './officeShell'

/*
 * 플랫폼 관리자 화면 틀 (D-18) — 화주 틀(CompanyLayout)과 같은 사무용 겉모양 · 같은 부품(officeShell · AccountCard skin="office")
 * - PC(lg 이상): 왼쪽 사이드바 240px — 로고 → 계정 카드(이름 · 관리자 · 펼치면 이메일 · 로그아웃) → 메뉴 묶음 운영 현황 · 신고 · 제재 · 정산
 *   메뉴 오른쪽 주황 배지 = 처리할 일 건수 (신고 접수+검토 중 · 이의 제기 대기 · 정산 대기+보류+확정). 건수는 Outlet context 로 페이지에도 넘김
 *   알림 종 · 주 버튼은 없음 (관리자에게 없는 기능)
 * - 휴대폰 · 태블릿: 위쪽 막대 56px(로고 · 메뉴) + 왼쪽 서랍 (화주와 같은 MenuDrawer)
 * - 본문: 화주 목록 · 상세와 같은 규칙 (padding 16 / 32 / 40 · 최대 1600px 가운데)
 * - 로그아웃: logoutMe → logout → '/' (예전과 같음). 본문에서 에러가 나도 메뉴는 그대로 (화면을 옮기면 다시 그림)
 */
const ICON = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  report: 'M5 21V4M5 4h11l-2 4 2 4H5',
  sanction: 'M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8',
  settlement: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  payment: 'M3 7h18v12H3zM3 11h18M7 15h3',
  stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
}
// count: 처리할 일 건수 (useAdminCountsSource 의 키를 더함). 0 이면 배지 없음
// group: 사이드바 묶음 (한눈에 보기 / 신고 · 제재 / 결제 · 정산)
const GROUPS = ['한눈에 보기', '신고 · 제재', '결제 · 정산']
const MENU = [
  { to: '/admin', label: '운영 현황', icon: ICON.home, exact: true, group: '한눈에 보기' },
  { to: '/admin/stats', label: '통계', icon: ICON.stats, group: '한눈에 보기' },
  { to: '/admin/reports', label: '신고', icon: ICON.report, count: (c) => sum(c, 'received', 'inReview'), hint: '처리할 신고', group: '신고 · 제재' },
  { to: '/admin/sanctions', label: '제재', icon: ICON.sanction, count: (c) => sum(c, 'appeal'), hint: '답할 이의 제기', group: '신고 · 제재' },
  { to: '/admin/payments', label: '수금 (입금 확인)', icon: ICON.payment, count: (c) => sum(c, 'payWaiting'), hint: '입금 확인할 건', group: '결제 · 정산' },
  { to: '/admin/settlements', label: '정산', icon: ICON.settlement, count: (c) => sum(c, 'pending', 'onHold', 'confirmed'), hint: '처리할 정산', group: '결제 · 정산' },
]
const sum = (c, ...keys) => (c ? keys.reduce((a, k) => a + (c[k] ?? 0), 0) : 0)
// 신고 상세(/admin/reports/31)도 "신고" 아래로 봄. 운영 현황은 /admin 하나만
const isActive = (m, pathname) => (m.exact ? pathname === m.to || pathname === `${m.to}/` : pathname === m.to || pathname.startsWith(`${m.to}/`))

function AdminNav({ pathname, counts, onNavigate }) {
  return (
    <nav aria-label="관리자 메뉴" className="flex flex-col gap-4">
      {GROUPS.map((g) => (
      <div key={g}>
        <p className="mb-1 px-3 text-[14px] font-semibold leading-5 text-gray-600">{g}</p>
        <ul className="flex flex-col gap-0.5">
          {MENU.filter((m) => m.group === g).map((m) => {
            const on = isActive(m, pathname)
            const n = m.count ? m.count(counts) : 0
            return (
              <li key={m.to}>
                <Link to={m.to} onClick={onNavigate} aria-current={on ? 'page' : undefined} className={`${ITEM} ${on ? ITEM_ON : ITEM_OFF}`}>
                  <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${on ? 'text-gray-900' : 'text-gray-500'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
                  <span className="min-w-0 flex-1 truncate">{m.label}</span>
                  {n > 0 && (
                    <span className="ml-auto inline-flex h-[22px] min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 px-[7px] text-[14px] font-bold tabular-nums leading-5 text-amber-900">
                      {n > 99 ? '99+' : n}<span className="sr-only">건, {m.hint}</span>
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

export default function AdminLayout() {
  const user = useSelector((s) => s.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const closeMenu = useCallback(() => setOpen(false), [])
  const menuBtn = useRef(null)
  const { counts, countsAt, refreshCounts } = useAdminCountsSource(pathname)
  const onLogout = () => logoutMe().catch(() => {}).finally(() => { dispatch(logout()); navigate('/') })

  // 서랍이 열린 채 창이 lg 이상으로 넓어지면 닫음 (화주 틀과 같음)
  useEffect(() => {
    if (!open) return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => { if (mq.matches) setOpen(false) }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [open])

  return (
    <div className="min-h-screen bg-page lg:flex">
      {/* PC 사이드바 (240px). 낮은 창(1280×720)에서는 사이드바 안에서 스크롤 */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-gray-200 bg-white px-4 py-5 lg:flex">
        <div className="mb-4 flex items-center justify-between gap-2 pl-1">
          <Link to="/admin" className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
        </div>
        <AccountCard skin="office" name={user?.name} role="관리자" email={user?.email} onLogout={onLogout} />
        <div className="mt-1"><AdminNav pathname={pathname} counts={counts} /></div>
      </aside>

      {/* 휴대폰 · 태블릿 위쪽 막대 56px: 로고 · 메뉴 */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-gray-200 bg-white pl-4 pr-2 lg:hidden">
        <Link to="/admin" className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
        <button
          ref={menuBtn}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls={open ? 'admin-menu' : undefined}
          aria-haspopup="dialog"
          aria-label="메뉴"
          className={`${ICON_BTN} text-gray-700 hover:bg-gray-100`}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </header>
      {open && (
        <MenuDrawer onClose={closeMenu} returnRef={menuBtn} menuId="admin-menu">
          <div className="flex items-center justify-between gap-2 pl-1">
            <Link to="/admin" onClick={closeMenu} className={`flex min-h-10 items-center rounded-md ${FOCUS}`}><Logo /></Link>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기" className={`${ICON_BTN} text-gray-600 hover:bg-gray-100 hover:text-gray-900`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {/* 계정 한 줄 */}
          <div className="mt-3 flex items-center gap-2.5 rounded-[10px] border border-gray-200 p-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-900 text-[15px] font-bold text-white" aria-hidden="true">{(user?.name ?? '?').slice(0, 1)}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-[22px] text-gray-900">{user?.name}</span>
              <span className="block truncate text-[14px] leading-5 text-gray-600">관리자</span>
            </span>
          </div>
          <div className="mt-5"><AdminNav pathname={pathname} counts={counts} onNavigate={closeMenu} /></div>
          <div className="mt-auto pt-4">
            <button type="button" onClick={onLogout} className={`${officeBtn('outline', 'md')} w-full`}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={LOGOUT_ICON} /></svg>
              로그아웃
            </button>
          </div>
        </MenuDrawer>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 xl:px-10">
        <div className="mx-auto max-w-[1600px]">
          <ErrorBoundary key={pathname} home="/admin"><Suspense fallback={<Loading />}><Outlet context={{ counts, countsAt, refreshCounts }} /></Suspense></ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
