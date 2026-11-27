import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { getNotifications, getUnreadCount, readAllNotifications, readNotification } from '../../api/notificationApi'
import { errorMessage } from '../../api/axios'
import { FOCUS, FOCUS_IN } from '../common/ui'
import { dateTime } from '../../utils/format'
import { notificationKind } from './notificationKind'
import { useReducedMotion } from '../../utils/useReducedMotion'

/*
 * 헤더 알림 벨 (2차_내용 1-4 NotificationBell, P6-2)
 * - 벨 + 안 읽은 수 (1분마다, 탭이 보일 때만 다시 확인)
 * - 누르면 최근 알림 목록. 알림을 누르면 읽음 처리 + 관련 화면으로 이동, "모두 읽음"
 * - 줄마다 분류 칩(신고 · 제재 / 지원 · 선정 / 배차 · 취소 …, 색 = 성격) + 맨 아래 "○○에서 보기 ›" (분류 · 이동 주소는 notificationKind.js)
 * - PC 사이드바 · 휴대폰 머리줄에 둘 다 놓이므로 지금 보이는 쪽 하나만 동작 (screen)
 * - 목록 창은 body 바로 아래에 그림 (createPortal). 사이드바는 sticky 라서 자기만의 층(stacking context)을 만듦
 *   → 사이드바 안에 그리면 z-50 이어도 본문(탭 · 검색창)에 덮이고, overflow 에 잘림
 * - 움직임(화주 홈 확인할 일 판과 같은 결): 열면 벨 아래에서 펼쳐지듯 나타나고(co-menu-in) 알림 줄이 차례로 올라옴,
 *   닫으면(벨 · 밖 · Esc) 140ms 동안 살짝 올라가며 흐려진 뒤 사라짐(co-menu-out). 기사 틀(console)과 움직임 줄이기는 움직임 없음
 */
const POLL_MS = 60000
const PAGE_SIZE = 10
const PANEL_W = 360
const BELL = 'M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0'
const MEDIA = { desktop: '(min-width: 1024px)', mobile: '(max-width: 1023.98px)' }

/** screen = 'desktop'(lg 이상, 사이드바) | 'mobile'(lg 미만, 머리줄). role = 'COMPANY' | 'DRIVER' (이동할 화면) */
// size="office": 화주 사무용 (3차 시안 화주틀 1번) — 40×40 단추 · 22px 종 · 안 읽은 수는 종 오른쪽 위 14px 배지(20px). 기본값은 기사 화면 그대로
// size="console": 기사 틀 (D-04, 작은모양_통일 규칙) — 48×48 네모 단추 · 종 선 네모 끝 2.5 · 안 읽은 수 14px 빨강 네모. 목록 창은 화주와 같이 씀(그대로)
const LOOK = {
  console: {
    btn: 'relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-none text-neutral-900 transition-colors hover:bg-neutral-100 motion-reduce:transition-none',
    on: 'bg-neutral-100',
    icon: 'h-6 w-6 shrink-0',
    badge: 'absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-none bg-red-700 px-1 text-[14px] font-extrabold leading-none tabular-nums text-white',
    stroke: { strokeWidth: 2.5, strokeLinecap: 'square', strokeLinejoin: 'miter' },
    panel: 'console',
  },
  default: {
    btn: 'relative rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 motion-reduce:transition-none',
    on: 'bg-slate-100 text-slate-900',
    icon: 'h-6 w-6',
    badge: 'absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold leading-none tabular-nums text-white ring-2 ring-white',
  },
  office: {
    btn: 'relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-600 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-gray-100 hover:text-gray-900 motion-reduce:transition-none',
    on: 'bg-gray-100 text-gray-900',
    icon: 'h-[22px] w-[22px] shrink-0',
    // 종 오른쪽 위에 배지가 살짝 겹침: 배지 왼쪽 끝이 종 가운데 오른쪽(단추 20px)에서 시작해 종 어깨를 흰 테(2px)로 덮음 → 붙어 있는 한 덩어리로 보임
    // 위로 5px(흰 테 포함) 나가도 휴대폰 머리줄(단추 위 8px) 안
    badge: 'absolute -top-[3px] left-[19px] inline-flex h-5 items-center justify-center rounded-full bg-red-600 px-1 text-[14px] font-bold leading-5 tabular-nums text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] ring-2 ring-white',
    // 자릿수(1 · 2 · "99+")마다 배지 폭 고정, 단추 오른쪽으로 나가는 만큼(흰 테 포함 1 · 9 · 19px)만 오른쪽 여백 → 옆 메뉴 단추 · 사이드바 끝과 안 겹침. 수가 없으면 여백 없음
    fit: [['min-w-5', 'me-px'], ['w-7', 'me-[9px]'], ['w-[38px]', 'me-[19px]']],
  },
}

/*
 * 목록 창 모양. 기본 = 지금 모양 그대로 (화주 · 기사 기본이 같이 씀)
 * console(기사 틀, D-04): 2px 검정 · 모서리 0 · 그림자 없음 · 글자 14px 이상 · 대비 4.5 이상 · 누르는 곳 48px
 *   읽은 알림 = 회색 바탕 + 흐리게, 안 읽은 알림 = 흰 바탕 + 굵은 제목
 */
const CHIP_DEFAULT = {
  go: 'bg-blue-50 text-blue-800',
  done: 'bg-green-50 text-green-800',
  bad: 'bg-red-50 text-red-700',
  warn: 'bg-amber-50 text-amber-800',
  info: 'bg-violet-50 text-violet-800',
  plain: 'bg-slate-100 text-slate-700',
}
const CHIP_CONSOLE = {
  go: 'border-blue-700 text-blue-800',
  done: 'border-green-700 text-green-800',
  bad: 'border-red-700 text-red-700',
  warn: 'border-amber-700 text-amber-800',
  info: 'border-violet-700 text-violet-800',
  plain: 'border-neutral-900 text-neutral-900',
}
const PANEL = {
  default: {
    box: 'fixed z-50 flex max-h-[min(560px,calc(100vh-96px))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.16)]',
    head: 'flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3',
    title: 'text-[16px] font-bold text-slate-900',
    readAll: 'rounded px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-900 disabled:cursor-default disabled:text-slate-400',
    error: 'px-4 py-3 text-[14px] text-rose-700',
    loading: 'px-4 py-8 text-center text-[14px] text-slate-500',
    emptyTitle: 'text-[15px] font-semibold text-slate-700',
    emptyDesc: 'mt-1 text-[14px] text-slate-500',
    list: 'divide-y divide-slate-100',
    item: (read) => `flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 motion-reduce:transition-none ${read ? '' : 'bg-indigo-50/60'}`,
    dot: (read) => `mt-2 h-2 w-2 shrink-0 rounded-full ${read ? 'bg-transparent' : 'bg-indigo-600'}`,
    meta: 'flex items-center justify-between gap-2 text-[14px]',
    // 분류 칩 (신고 · 제재 / 지원 · 선정 / 배차 · 취소 …): 색으로 성격, 글자로 분류
    chip: (tone) => `inline-flex h-6 items-center rounded-md px-2 text-[13px] font-bold leading-5 ${CHIP_DEFAULT[tone] ?? CHIP_DEFAULT.plain}`,
    time: 'shrink-0 tabular-nums text-slate-500',
    name: (read) => `mt-0.5 block text-[15px] ${read ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`,
    body: 'mt-0.5 line-clamp-2 block text-[14px] text-slate-600',
    go: 'mt-1.5 inline-flex items-center gap-0.5 text-[13px] font-semibold text-indigo-700',
    moreWrap: 'border-t border-slate-100 p-2',
    more: 'h-10 w-full rounded-lg text-[14px] font-semibold text-slate-700 hover:bg-slate-50 disabled:text-slate-400',
  },
  console: {
    box: 'fixed z-50 flex max-h-[min(560px,calc(100vh-96px))] flex-col overflow-hidden rounded-none border-2 border-neutral-900 bg-white',
    head: 'flex items-center justify-between gap-3 border-b border-neutral-900 py-1 pl-4 pr-2',
    title: 'text-[18px] font-black leading-7 text-neutral-900',
    readAll: 'inline-flex h-12 items-center rounded-none px-2 text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-600 disabled:cursor-default disabled:text-neutral-500 disabled:no-underline',
    error: 'flex items-start gap-2 px-4 py-3 text-[16px] font-extrabold leading-6 text-red-700',
    loading: 'px-4 py-8 text-center text-[16px] font-bold text-neutral-600',
    emptyTitle: 'text-[18px] font-black leading-7 text-neutral-900',
    emptyDesc: 'mt-1 text-[16px] font-semibold leading-6 text-neutral-600',
    list: 'divide-y divide-neutral-300',
    // 읽은 알림 = 회색 바탕 + 흐리게(60%), 안 읽은 알림 = 흰 바탕 그대로. 한눈에 갈리게 (막대 표시는 뜻이 안 읽혀서 뺌)
    item: (read) => `flex min-h-12 w-full gap-3 px-4 py-3 text-left transition-[background-color,opacity] motion-reduce:transition-none ${read ? 'bg-neutral-100 opacity-60 hover:opacity-90' : 'bg-white hover:bg-neutral-50'}`,
    dot: () => 'hidden',
    meta: 'flex items-center justify-between gap-2 text-[14px] leading-5',
    chip: (tone) => `inline-flex h-6 items-center rounded-none border-2 px-1.5 text-[14px] font-extrabold leading-5 ${CHIP_CONSOLE[tone] ?? CHIP_CONSOLE.plain}`,
    time: 'shrink-0 font-semibold tabular-nums text-neutral-600',
    name: (read) => `mt-0.5 block text-[16px] leading-6 ${read ? 'font-semibold text-neutral-700' : 'font-extrabold text-neutral-900'}`,
    body: 'mt-0.5 line-clamp-2 block text-[15px] font-semibold leading-[22px] text-neutral-600',
    go: 'mt-1.5 inline-flex items-center gap-0.5 text-[14px] font-extrabold text-neutral-900 underline underline-offset-4',
    moreWrap: 'border-t border-neutral-300 p-2',
    more: 'h-12 w-full rounded-none border-2 border-neutral-900 text-[16px] font-extrabold text-neutral-900 hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-500',
  },
}

// panel: 목록 창 모양만 따로 고를 때 (기사는 종 단추는 office 그대로, 목록 창은 기사 틀 console — 내 지원 · 진행 중 화면과 같은 검정 네모)
export default function NotificationBell({ screen, role, size = 'default', panel }) {
  const query = MEDIA[screen]
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  const base = LOOK[size] ?? LOOK.default
  return matches ? <Bell role={role} look={panel ? { ...base, panel } : base} /> : null
}

function Bell({ role, look }) {
  const P = PANEL[look.panel] ?? PANEL.default
  const navigate = useNavigate()
  const panelId = useId()
  const btnRef = useRef(null)
  const panelRef = useRef(null)
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const [items, setItems] = useState(null) // null = 아직 안 불러옴
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const reduced = useReducedMotion()
  const animate = !reduced && look.panel !== 'console'
  // 닫기: 움직임이 있으면 닫히는 움직임(140ms)이 끝난 뒤 실제로 닫음
  const close = useCallback(() => {
    if (!animate) { setOpen(false); return }
    setClosing(true)
  }, [animate])
  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => { setOpen(false); setClosing(false) }, 140)
    return () => clearTimeout(t)
  }, [closing])

  const refreshCount = useCallback(() => {
    getUnreadCount().then((res) => setCount(res.data.count)).catch(() => {})
  }, [])

  // 안 읽은 수: 처음 + 1분마다(탭이 안 보이면 쉼) + 탭으로 돌아왔을 때
  useEffect(() => {
    refreshCount()
    const t = setInterval(() => { if (!document.hidden) refreshCount() }, POLL_MS)
    const onVisible = () => { if (!document.hidden) refreshCount() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [refreshCount])

  const load = useCallback(async (p) => {
    setLoading(true)
    setError('')
    try {
      const res = await getNotifications({ page: p, size: PAGE_SIZE })
      setItems((prev) => (p === 1 || !prev ? res.data.content : [...prev, ...res.data.content]))
      setPage(p)
      setHasNext(res.data.hasNext)
    } catch (err) {
      setError(errorMessage(err, '알림을 불러오지 못했어요.'))
    } finally {
      setLoading(false)
    }
  }, [])

  // 목록 창 위치: 벨 아래, 화면 밖으로 나가지 않게
  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(PANEL_W, window.innerWidth - 32)
    const left = Math.min(Math.max(16, r.left), window.innerWidth - width - 16)
    setPos({ top: r.bottom + 8, left, width })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open, place])

  // 밖을 누르거나 Esc 면 닫기 (Esc 는 벨로 초점 되돌림)
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!panelRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) close()
    }
    const onKey = (e) => { if (e.key === 'Escape') { close(); btnRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open, close])

  const toggle = () => {
    if (closing) { setClosing(false); return } // 닫히는 중에 다시 누르면 그대로 열린 채로
    if (open) { close(); return }
    load(1); refreshCount()
    setOpen(true)
  }

  const onPick = (n) => {
    if (!n.read) {
      // 먼저 화면에서 읽음으로 → 실패해도 이동은 그대로 (다음 확인 때 숫자가 맞춰짐)
      setItems((prev) => prev?.map((x) => (x.notificationId === n.notificationId ? { ...x, read: true } : x)))
      setCount((c) => Math.max(0, c - 1))
      readNotification(n.notificationId).catch(() => refreshCount())
    }
    const { to } = notificationKind(role, n)
    if (to) { setOpen(false); navigate(to) }
  }

  const onReadAll = async () => {
    try {
      await readAllNotifications()
      setItems((prev) => prev?.map((x) => ({ ...x, read: true })))
      setCount(0)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const label = count > 0 ? `알림, 안 읽은 알림 ${count}개` : '알림'
  const [fitW, fitRoom] = (count > 0 && look.fit?.[count > 99 ? 2 : count > 9 ? 1 : 0]) || ['', '']

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        className={`${look.btn} ${FOCUS} ${open ? look.on : ''} ${fitRoom}`}
      >
        <svg viewBox="0 0 24 24" className={look.icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...look.stroke} aria-hidden="true"><path d={BELL} /></svg>
        {count > 0 && (
          <span aria-hidden="true" className={`${look.badge} ${fitW}`}>
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="알림"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className={`${P.box} ${animate ? (closing ? 'co-menu-out' : 'co-menu-in') : ''}`}
        >
          <div className={P.head}>
            <h2 className={P.title}>알림</h2>
            <button
              type="button"
              onClick={onReadAll}
              disabled={count === 0}
              className={`${P.readAll} ${FOCUS}`}
            >
              모두 읽음
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {error && <p role="alert" className={P.error}>{error}</p>}
            {items === null && loading && <p className={P.loading}>불러오는 중…</p>}
            {items && items.length === 0 && (
              <div className="px-4 py-10 text-center">
                <p className={P.emptyTitle}>새 알림이 없어요</p>
                <p className={P.emptyDesc}>배차 · 운송 상태가 바뀌면 여기에 알려 드려요.</p>
              </div>
            )}
            {items && items.length > 0 && (
              <ul className={P.list}>
                {items.map((n, i) => { const k = notificationKind(role, n); return (
                  <li key={n.notificationId} className={animate ? 'motion-safe:animate-[co-swap_var(--co-d3)_var(--co-eo)_both]' : ''}
                    style={animate ? { animationDelay: `${60 + Math.min(i % PAGE_SIZE, 7) * 35}ms` } : undefined}>
                    <button
                      type="button"
                      onClick={() => onPick(n)}
                      className={`${P.item(n.read)} ${FOCUS_IN}`}
                    >
                      <span aria-hidden="true" className={P.dot(n.read)} />
                      <span className="min-w-0 flex-1">
                        <span className={P.meta}>
                          <span className={P.chip(k.tone)}>{k.cat}</span>
                          <time dateTime={n.createdAt} className={P.time}>{ago(n.createdAt)}</time>
                        </span>
                        <span className={P.name(n.read)}>
                          {!n.read && <span className="sr-only">안 읽음, </span>}{n.title}
                        </span>
                        <span className={P.body}>{n.body}</span>
                        {k.to && <span aria-hidden="true" className={P.go}>{k.toLabel}에서 보기<span>›</span></span>}
                      </span>
                    </button>
                  </li>
                ) })}
              </ul>
            )}
            {hasNext && (
              <div className={P.moreWrap}>
                <button type="button" onClick={() => load(page + 1)} disabled={loading} className={`${P.more} ${FOCUS}`}>
                  {loading ? '불러오는 중…' : '이전 알림 더 보기'}
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

/** "방금" · "5분 전" · "3시간 전" · 하루가 넘으면 "11.9 14:02" */
function ago(s) {
  const t = new Date(s).getTime()
  if (Number.isNaN(t)) return dateTime(s)
  const min = Math.floor((Date.now() - t) / 60000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`
  return dateTime(s)
}
