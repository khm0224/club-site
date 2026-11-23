import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { getNotifications, getUnreadCount, readAllNotifications, readNotification } from '../../api/notificationApi'
import { errorMessage } from '../../api/axios'
import { FOCUS, FOCUS_IN } from '../common/ui'
import { dateTime, notificationTypeLabel } from '../../utils/format'

/*
 * 헤더 알림 벨 (2차_내용 1-4 NotificationBell, P6-2)
 * - 벨 + 안 읽은 수 (1분마다, 탭이 보일 때만 다시 확인)
 * - 누르면 최근 알림 목록. 알림을 누르면 읽음 처리 + 관련 화면으로 이동, "모두 읽음"
 * - PC 사이드바 · 휴대폰 머리줄에 둘 다 놓이므로 지금 보이는 쪽 하나만 동작 (screen)
 * - 목록 창은 body 바로 아래에 그림 (createPortal). 사이드바는 sticky 라서 자기만의 층(stacking context)을 만듦
 *   → 사이드바 안에 그리면 z-50 이어도 본문(탭 · 검색창)에 덮이고, overflow 에 잘림
 */
const POLL_MS = 60000
const PAGE_SIZE = 10
const PANEL_W = 360
const BELL = 'M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0'
const MEDIA = { desktop: '(min-width: 1024px)', mobile: '(max-width: 1023.98px)' }

/** screen = 'desktop'(lg 이상, 사이드바) | 'mobile'(lg 미만, 머리줄). role = 'COMPANY' | 'DRIVER' (이동할 화면) */
// size="office": 화주 사무용 (3차 시안 화주틀 1번) — 40×40 단추 · 22px 종 · 안 읽은 수는 종 오른쪽 위 14px 배지(20px). 기본값은 기사 화면 그대로
const LOOK = {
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
    // 종 오른쪽 위 모서리 배지: 왼쪽 아래 귀퉁이가 종 그림 상자 오른쪽 위 귀퉁이에 4 · 6px 걸침 (종 선은 안 덮음) → 오른쪽 · 위로 나감
    // 위로 7px(흰 테 포함) 나가도 휴대폰 머리줄(단추 위 8px) 안
    badge: 'absolute -top-[5px] left-[27px] inline-flex h-5 items-center justify-center rounded-full bg-red-600 text-[14px] font-bold leading-5 tabular-nums text-white ring-2 ring-white',
    // 자릿수(1 · 2 · "99+")마다 배지 폭 고정, 단추 오른쪽으로 나가는 만큼(흰 테 포함 9 · 17 · 27px)만 오른쪽 여백 → 옆 메뉴 단추 · 사이드바 끝과 안 겹침. 수가 없으면 여백 없음 (지금 모양 그대로)
    fit: [['w-5', 'me-[9px]'], ['w-7', 'me-[17px]'], ['w-[38px]', 'me-[27px]']],
  },
}

export default function NotificationBell({ screen, role, size = 'default' }) {
  const query = MEDIA[screen]
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches ? <Bell role={role} look={LOOK[size] ?? LOOK.default} /> : null
}

function Bell({ role, look }) {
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
      if (!panelRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const toggle = () => {
    if (!open) { load(1); refreshCount() }
    setOpen(!open)
  }

  const onPick = (n) => {
    if (!n.read) {
      // 먼저 화면에서 읽음으로 → 실패해도 이동은 그대로 (다음 확인 때 숫자가 맞춰짐)
      setItems((prev) => prev?.map((x) => (x.notificationId === n.notificationId ? { ...x, read: true } : x)))
      setCount((c) => Math.max(0, c - 1))
      readNotification(n.notificationId).catch(() => refreshCount())
    }
    const to = linkOf(role, n)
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
        <svg viewBox="0 0 24 24" className={look.icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BELL} /></svg>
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
          className="fixed z-50 flex max-h-[min(560px,calc(100vh-96px))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <h2 className="text-[16px] font-bold text-slate-900">알림</h2>
            <button
              type="button"
              onClick={onReadAll}
              disabled={count === 0}
              className={`rounded px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-900 disabled:cursor-default disabled:text-slate-400 ${FOCUS}`}
            >
              모두 읽음
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {error && <p role="alert" className="px-4 py-3 text-[14px] text-rose-700">{error}</p>}
            {items === null && loading && <p className="px-4 py-8 text-center text-[14px] text-slate-500">불러오는 중…</p>}
            {items && items.length === 0 && (
              <div className="px-4 py-10 text-center">
                <p className="text-[15px] font-semibold text-slate-700">새 알림이 없어요</p>
                <p className="mt-1 text-[14px] text-slate-500">배차 · 운송 상태가 바뀌면 여기에 알려 드려요.</p>
              </div>
            )}
            {items && items.length > 0 && (
              <ul className="divide-y divide-slate-100">
                {items.map((n) => (
                  <li key={n.notificationId}>
                    <button
                      type="button"
                      onClick={() => onPick(n)}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 motion-reduce:transition-none ${FOCUS_IN} ${n.read ? '' : 'bg-indigo-50/60'}`}
                    >
                      <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-indigo-600'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2 text-[13px]">
                          <span className="font-semibold text-slate-500">{notificationTypeLabel(n.type)}</span>
                          <time dateTime={n.createdAt} className="shrink-0 tabular-nums text-slate-500">{ago(n.createdAt)}</time>
                        </span>
                        <span className={`mt-0.5 block text-[15px] ${n.read ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`}>
                          {!n.read && <span className="sr-only">안 읽음, </span>}{n.title}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[14px] text-slate-600">{n.body}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {hasNext && (
              <div className="border-t border-slate-100 p-2">
                <button type="button" onClick={() => load(page + 1)} disabled={loading} className={`h-10 w-full rounded-lg text-[14px] font-semibold text-slate-700 hover:bg-slate-50 disabled:text-slate-400 ${FOCUS}`}>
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

/** 알림을 눌렀을 때 갈 화면. 없으면 이동하지 않고 읽음만 */
function linkOf(role, n) {
  if (role === 'COMPANY') {
    if (n.shipmentId) return `/company/requests/${n.shipmentId}`
    if (n.type === 'VERIFICATION_RESULT') return '/company/verify'
    return null
  }
  switch (n.type) {
    case 'APPLICATION_SELECTED':
    case 'SHIPMENT_STATUS_CHANGED':
      return '/driver/ongoing'
    case 'ASSIGNMENT_CANCELLED':
      return '/driver/history?filter=CANCELLED'
    case 'SETTLEMENT_PAID':
      return '/driver/history?filter=COMPLETED'
    case 'VERIFICATION_RESULT':
    case 'LICENSE_EXPIRING':
      return '/driver/verify'
    default:
      return n.shipmentId ? `/driver/open/${n.shipmentId}` : null
  }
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
