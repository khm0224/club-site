import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelRequest, getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, FOCUS_IN, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import ShipmentTable from '../../components/company/ShipmentTable'
import OfficeToast from '../../components/company/OfficeToast'
import { OfficeIcon, Tick } from '../../components/company/OfficeParts'
import { CARD, ENTER, EASE_COLOR, STATUS_TONE, enterDelay, officeBtn } from '../../components/company/office'
import { dayWord, hhmm, isOverdue, nameOf } from '../../components/company/shipmentRow'
import { recruitmentPhase, urgencyOf, urgentRecruitingCount } from '../../utils/recruitment'
import { useReducedMotion } from '../../utils/useReducedMotion'
import Collapse, { Chevron } from '../../components/company/detail/Collapse'
import { num, toMs, won } from '../../utils/format'

/*
 * 화주 홈 — 3차 시안 화주홈목록 3번 (사무용 겉모양). 위에서부터:
 * 1. 확인할 일 : 머리 오른쪽 [확인할 일 n건] 단추 → 누르면 판(모달)에 긴급 모집(배차 대기 + 상차 12시간 안, 빨강) · 하차 완료(완료 확인 필요, 보라) · 상차 지남 · 배차 전(회색, 곧 자동 취소)
 *    판 안 줄마다 큰 건수 + 문장 + 할 일 버튼 (줄 전체가 눌림). 체크 칸은 없음 — 실제 일을 하면 사라짐. 없으면 판에 회색 한 줄
 *    단추: 긴급 모집이 있으면 빨강 건수, 자동 확인으로 새로 생기면 단추가 옅은 남색으로 한 번 반짝 (홈 자리를 덜 차지하게 판으로 뺌)
 *    (지원한 기사님 수는 목록 API 에 없어 뺌)
 * 2. 숫자 줄 : 배차 대기 · 배차 완료 · 운송 중 · 하차 완료 · 이번 달 완료 · 이번 달 운송비 (완료 확인한 운송 기준)
 * 3. 오늘 · 내일 운송 : 배차 대기 · 배차 완료 · 운송 중 · 하차 완료 목록(각 50건)에서 상차일이 오늘 · 내일인 것 ("운송 한 줄", 오늘 위)
 * 데이터: getSummary() + getMyRequests({ status, page: 1, size: 50 }) × 4. 상차 지남은 배차 대기 목록으로 화면에서 셈 (1분마다)
 * 이 화면을 열어 두면 1분마다(그리고 탭이 다시 보일 때) 숫자를 다시 보고, 바뀌면 네 목록을 다시 받아
 *   바뀐 줄 강조 + 오른쪽 아래 알림(role=status, 바뀐 때 한 번만 읽힘) + (허락했다면) 브라우저 알림 (지금과 같은 문구)
 * 처음 불러오기가 실패하면 판 대신 오류 + "다시 불러오기". 이미 그려진 뒤의 확인 실패는 조용히 넘기고 다음 확인 때 다시
 */
const CAN_NOTIFY = typeof window !== 'undefined' && 'Notification' in window
const POLL_MS = 60000
const FLASH_MS = 3000 // 바뀐 줄 강조: 움직임 2.4초 (움직임 줄이기면 바탕만) → 3초에 class 뺌
const DAY = 86400000
const STATUSES = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED']
const fetchLists = async () => {
  const res = await Promise.all(STATUSES.map((status) => getMyRequests({ status, page: 1, size: 50 })))
  return res.flatMap((r) => (Array.isArray(r.data?.content) ? r.data.content : []))
}
const fetchAll = () => Promise.all([getSummary(), fetchLists()])
const COUNT_KEYS = ['requested', 'assigned', 'pickedUp', 'delivered', 'completedThisMonth']
// 숫자가 늘었을 때 알려 줄 말 (브라우저 알림 문구 그대로)
const CHANGE_TEXT = [
  ['assigned', '기사님이 배차를 수락했어요'],
  ['pickedUp', '운송이 시작됐어요'],
  ['delivered', '하차가 끝났어요'],
  ['completedThisMonth', '운송이 완료됐어요'],
]
const statusMap = (rows) => new Map(rows.map((r) => [r.shipmentId, r.status]))
// 확인할 일 건수 (홈 줄 · 바뀐 줄 강조가 같이 씀)
const todoCounts = (rows, summary, now) => ({
  urgent: urgentRecruitingCount(rows, now),
  delivered: summary?.delivered ?? 0,
  overdue: rows.filter((r) => isOverdue(r, now)).length,
})

export default function DashboardPage() {
  const [summary, setSummary] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [actError, setActError] = useState('') // 요청 취소 실패
  const [retrying, setRetrying] = useState(false)
  const [checkedAt, setCheckedAt] = useState(null) // 마지막으로 숫자를 확인한 시각
  const [now, setNow] = useState(() => Date.now()) // 상차 지남 · 찾는 중 n시간째 (1분마다)
  const [changed, setChanged] = useState(() => new Set()) // 자동 확인으로 바뀐 요청 id (3초)
  const [todoChanged, setTodoChanged] = useState(() => new Set()) // 자동 확인으로 건수가 바뀐(새로 생긴) 확인할 일 줄 (3초)
  const [toast, setToast] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [confirm, confirmDialog] = useConfirm()
  const { me, refreshCounts, applyCounts } = useLayoutMe() // refreshCounts: 틀(사이드바) 상태 건수 다시 불러오기 · applyCounts: 받은 숫자를 사이드바에 바로
  const reverify = needsReverify(me) // 승인은 그대로, 본인인증만 풀림 → 다시 할 때까지 요청 등록 불가
  const locked = me != null && (me.verificationStatus !== 'APPROVED' || reverify) // 인증 전: "인증하고 요청하기"로
  const [perm, setPerm] = useState(() => (CAN_NOTIFY ? Notification.permission : 'denied'))
  const prev = useRef(null) // 직전 숫자 (바뀜 비교용). null = 아직 한 번도 못 불러옴
  const prevRows = useRef(new Map()) // 직전 목록의 id → 상태 (바뀐 줄 찾기)
  const prevTodo = useRef(null) // 직전 확인할 일 건수 (바뀐 줄 찾기)
  const busy = useRef(false) // 불러오기 · 확인이 겹치지 않게
  const toastSeq = useRef(0)
  const flashTimer = useRef(null)
  const kpiRef = useRef(null)
  const headingRef = useRef(null)

  const apply = (s, list) => {
    setSummary(s)
    setRows(list)
    setCheckedAt(Date.now())
    prev.current = s
    prevRows.current = statusMap(list)
    prevTodo.current = todoCounts(list, s, Date.now())
  }

  // 현황 숫자 + 네 목록 (다시 불러오기 · 처음 실패 뒤의 확인 · 취소 뒤)
  const load = useCallback(async () => {
    try {
      const [summaryRes, list] = await fetchAll()
      apply(summaryRes.data, list)
      applyCounts(summaryRes.data)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [applyCounts])

  // 처음 한 번
  useEffect(() => {
    const first = async () => {
      busy.current = true
      try {
        const [summaryRes, list] = await fetchAll()
        apply(summaryRes.data, list)
        applyCounts(summaryRes.data)
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        busy.current = false
      }
    }
    first()
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => { clearInterval(t); clearTimeout(flashTimer.current) }
  }, [applyCounts]) // applyCounts 는 틀이 한 번 만든 함수라 바뀌지 않음 → 처음 한 번만 실행

  // 숫자 확인 (탭이 안 보이면 쉼). 바뀌었으면 네 목록을 다시 받아 바뀐 줄 강조 + 알림
  const check = useCallback(async () => {
    if (document.hidden || busy.current) return
    busy.current = true
    try {
      if (!prev.current) {
        await load() // 처음 불러오기가 실패했으면 전체를 다시
        return
      }
      const s = (await getSummary()).data
      applyCounts(s) // 사이드바 건수도 같은 응답으로 (틀은 대시보드에서 따로 부르지 않음)
      const before = prev.current
      if (COUNT_KEYS.every((k) => s[k] === before[k])) {
        setCheckedAt(Date.now())
        return
      }
      const list = await fetchLists()
      const old = prevRows.current
      const oldTodo = prevTodo.current
      apply(s, list) // 둘 다 받은 뒤에 바꿈 → 목록을 못 받으면 다음 확인 때 같은 바뀜을 다시 알림
      // 직전 응답과 id · 상태 비교 → 바뀐 줄 (새로 생긴 줄 포함)
      const hit = list.filter((r) => old.get(r.shipmentId) !== r.status)
      clearTimeout(flashTimer.current)
      setChanged(new Set(hit.map((r) => r.shipmentId)))
      const newTodo = prevTodo.current
      setTodoChanged(new Set(Object.keys(newTodo).filter((k) => newTodo[k] > 0 && newTodo[k] !== oldTodo?.[k])))
      flashTimer.current = setTimeout(() => { setChanged(new Set()); setTodoChanged(new Set()) }, FLASH_MS)
      const msg = CHANGE_TEXT.filter(([k]) => s[k] > before[k]).map(([, m]) => m).join(' · ') || '운송 현황이 바뀌었어요'
      const done = hit.filter((r) => r.status === 'DELIVERED')
      toastSeq.current += 1
      setToast(
        done.length === 1 ? { id: toastSeq.current, text: `하차가 끝났어요 · ${nameOf(done[0])}`, to: `/company/requests/${done[0].shipmentId}` }
          : done.length > 1 ? { id: toastSeq.current, text: `하차가 끝났어요 · ${done.length}건`, to: '/company/requests?status=DELIVERED' }
            : { id: toastSeq.current, text: msg },
      )
      if (CAN_NOTIFY && Notification.permission === 'granted') new Notification('화물잇다', { body: msg, icon: '/favicon.svg', tag: 'hwamul-status' })
    } catch {
      // 이미 그려진 숫자 · 목록은 그대로 두고 다음 확인 때 다시
    } finally {
      busy.current = false
    }
  }, [load, applyCounts])

  // 1분마다 + 탭이 다시 보일 때 바로 한 번
  useEffect(() => {
    const t = setInterval(check, POLL_MS)
    const onVisible = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [check])

  const retry = async () => {
    if (busy.current) return
    busy.current = true
    setRetrying(true)
    setError('') // 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
    await load()
    setRetrying(false)
    busy.current = false
  }

  // 알림 닫힘: 닫기 버튼이 사라지며 포커스가 body 로 튀지 않게 → 숫자 줄 첫 칸, 없으면 제목으로
  const closeToast = (hadFocus) => {
    setToast(null)
    if (!hadFocus) return
    ;(kpiRef.current?.querySelector('a[href]') ?? headingRef.current)?.focus()
  }

  const askPermission = async () => {
    try { setPerm(await Notification.requestPermission()) } catch { setPerm('denied') }
  }

  // 상차 지난 배차 대기 취소 (목록과 같은 확인 문구). 줄이 사라지므로 끝나면 제목으로
  const onCancel = async (r) => {
    const ok = await confirm({
      title: '이 요청을 취소할까요?',
      desc: '취소하면 기사님 목록에서 바로 사라지고, 되돌릴 수 없어요.',
      rows: [['요청번호', `#${r.shipmentId}`], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['운송비', won(r.estimatedFare)]],
      okLabel: '요청 취소', cancelLabel: '돌아가기', danger: true,
    })
    if (!ok) return
    setBusyId(r.shipmentId)
    setActError('')
    try {
      await cancelRequest(r.shipmentId)
      refreshCounts()
      busy.current = true
      await load()
      busy.current = false
      headingRef.current?.focus()
    } catch (err) {
      setActError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const ready = !!summary && !!rows
  const todo = rows ? todoCounts(rows, summary, now) : null
  // 오늘 · 내일 상차 (상차 시각 순)
  const d0 = new Date(new Date(now).toDateString()).getTime()
  const soon = (rows ?? [])
    .filter((r) => { const t = toMs(r.pickupAt); return t != null && t >= d0 && t < d0 + 2 * DAY })
    .sort((a, b) => toMs(a.pickupAt) - toMs(b.pickupAt) || a.shipmentId - b.shipmentId)

  return (
    <>
      {confirmDialog}
      <header className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-3 ${ENTER}`} style={enterDelay(0)}>
        <div>
          <h1 ref={headingRef} tabIndex={-1} className={`rounded-md text-[24px] font-bold leading-8 text-gray-900 ${FOCUS}`}>홈</h1>
          {checkedAt && <p className="mt-1 text-[14px] leading-5 tabular-nums text-gray-600">{hhmm(checkedAt)} 확인 · 1분마다 다시 확인해요</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ready && <TodoButton counts={todo} changed={todoChanged} rows={rows} now={now} />}
          {CAN_NOTIFY && perm === 'default' && (
            <button type="button" onClick={askPermission} className={officeBtn('outline', 'lg')}>
              <OfficeIcon name="bell" size={18} />상태 바뀌면 알림 받기
            </button>
          )}
          {locked
            ? <Link to="/company/verify" className={officeBtn('locked', 'lg')}><OfficeIcon name="lock" size={18} />인증하고 요청하기</Link>
            : <Link to="/company/requests/new" className={officeBtn('primary', 'lg')}><OfficeIcon name="plus" size={18} />운송 요청하기</Link>}
        </div>
      </header>

      <Alert live className="mt-4">{error}</Alert>
      <Alert className="mt-4">{actError}</Alert>
      {!ready && (error || retrying) && (
        <div className="mt-3">
          <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry} className={officeBtn('outline')}>{retrying ? '불러오는 중…' : '다시 불러오기'}</button>
        </div>
      )}
      {!ready && !error && !retrying && <Loading />}

      {ready && (
        <>
          {/* 1. 확인할 일은 머리 오른쪽 단추 → 판 (TodoButton) */}

          {/* 2. 숫자 줄: 칸마다 상태색 점 + 이름 위, 큰 숫자 아래 (확인할 일을 단추로 빼고 남은 자리만큼 크게) */}
          <section ref={kpiRef} aria-label="운송 현황" className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
            <div className="@container">
              <div className="-mb-px -mr-px grid grid-cols-2 @min-[720px]:grid-cols-3 @min-[1080px]:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.6fr)]">
                <Count label="배차 대기" value={summary.requested} tone="REQUESTED" to="/company/requests?status=REQUESTED" />
                <Count label="배차됨" value={summary.assigned} tone="ASSIGNED" to="/company/requests?status=ASSIGNED" />
                <Count label="운송 중" value={summary.pickedUp} tone="PICKED_UP" to="/company/requests?status=PICKED_UP" />
                <Count label="하차 완료" value={summary.delivered} tone="DELIVERED" to="/company/requests?status=DELIVERED" />
                <Count label="이번 달 완료" value={summary.completedThisMonth} tone="COMPLETED" to="/company/requests?status=COMPLETED" />
                <div className="flex min-h-[112px] flex-col justify-between gap-2 border-b border-r border-gray-100 bg-gray-50/60 px-5 py-4">
                  <p className="flex flex-wrap items-center gap-x-2 text-[15px] font-semibold leading-5 text-gray-700">
                    이번 달 운송비
                    <span className="text-[14px] font-medium text-gray-600">완료 확인한 운송 기준</span>
                  </p>
                  <p className="whitespace-nowrap text-[26px] font-bold leading-8 tabular-nums text-gray-900 @min-[720px]:text-[32px] @min-[720px]:leading-9">
                    <Tick value={summary.fareThisMonth}>{num(summary.fareThisMonth)}</Tick><small className="ml-1 text-[16px] font-semibold text-gray-600">원</small>
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 3. 오늘 · 내일 운송 */}
          <section aria-labelledby="soon-h" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(2)}>
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-2">
              <h2 id="soon-h" className="text-[16px] font-bold leading-6 text-gray-900">오늘 · 내일 운송 <span className="sr-only">{soon.length}건</span></h2>
              <Link to="/company/requests" className={`group inline-flex min-h-10 items-center gap-1 rounded-md px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-800 ${FOCUS}`}>
                전체 요청 보기<OfficeIcon name="right" size={16} className="transition-[translate] duration-(--co-d1) ease-(--co-eo) group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </div>
            {soon.length === 0 ? (
              <Empty
                bare
                title="오늘 · 내일 상차할 운송이 없어요"
                desc={reverify ? '본인인증을 다시 하면 바로 운송을 요청할 수 있어요.' : locked ? (me.company ? '본인인증과 사업자 인증을 마치면 바로 운송을 요청할 수 있어요.' : '본인인증만 마치면 바로 운송을 요청할 수 있어요.') : '주소와 차종만 넣으면 요금이 바로 나와요.'}
                action={locked
                  ? <Link to="/company/verify" className={officeBtn('primary')}>인증하고 요청하기</Link>
                  : <Link to="/company/requests/new" className={officeBtn('outline')}>운송 요청하기</Link>}
              />
            ) : (
              <ShipmentTable rows={soon} now={now} order="asc" actions="home" changed={changed} busyId={busyId} onCancel={onCancel} />
            )}
          </section>
        </>
      )}

      <OfficeToast toast={toast} onClose={closeToast} />
    </>
  )
}

/*
 * 확인할 일 줄 (급한 순서). 옆 색 막대 없이 줄 바탕 색 · 큰 건수 색으로 구분 (색만으로 알리지 않게 종류 이름 · 문장이 같이)
 * 빨강 = 긴급 모집 하나뿐 · 보라 = 하차 완료(상태 6색) · 상차 지남은 회색 (곧 자동 취소라 화주가 꼭 할 일은 아님)
 * 줄 전체가 눌림: 할 일 버튼(진짜 링크)의 ::after 를 줄 전체로 늘림 (링크 안에 버튼을 넣지 않음)
 */
const TODO = [
  {
    key: 'urgent', kind: '긴급 모집', text: '상차까지 12시간이 안 남았는데 아직 기사가 없어요', verb: '배차 대기 보기', to: '/company/requests?status=REQUESTED', btn: 'danger',
    bar: 'bg-red-600', chip: 'bg-red-600 text-white', tile: 'bg-red-50 text-red-600', icon: 'warn',
    pick: (r, now) => r.status === 'REQUESTED' && recruitmentPhase(r.pickupAt, now) !== 'closed' && urgencyOf(r, now).auto,
  },
  {
    key: 'delivered', kind: '하차 완료', text: '하차가 끝났어요. 완료 확인이 필요해요', verb: '완료 확인하러 가기', to: '/company/requests?status=DELIVERED', btn: 'primary',
    bar: 'bg-violet-600', chip: 'bg-violet-600 text-white', tile: 'bg-violet-50 text-violet-700', icon: 'check',
    pick: (r) => r.status === 'DELIVERED',
  },
  {
    key: 'overdue', kind: '상차 지남 · 배차 전', text: '상차 시각이 지났는데 배차가 안 됐어요. 곧 자동으로 취소돼요', verb: '배차 대기 보기', to: '/company/requests?status=REQUESTED', btn: 'outline',
    bar: 'bg-gray-400', chip: 'bg-gray-700 text-white', tile: 'bg-gray-100 text-gray-600', icon: 'clock',
    pick: (r, now) => isOverdue(r, now),
  },
]
// 판 안 묶음마다 보여 줄 운송 줄 수 (나머지는 "외 n건")
const TODO_PEEK = 3
// 자동 확인으로 건수가 바뀐(새로 생긴) 줄: 목록 줄과 같은 강조 (2.4초 옅은 남색 → 원래 바탕, 움직임 줄이기면 3초 그대로 뒤 원래 바탕)
const TODO_FLASH = 'motion-safe:animate-[co-flash_2.4s_var(--co-eio)_both] motion-reduce:bg-indigo-50'

/**
 * 머리 오른쪽 [확인할 일 n] 단추. 누르면 판(모달)을 엶. 긴급 모집이 있으면 건수 칩이 빨강, 할 일이 있으면 먹색, 없으면 회색
 * changed(자동 확인으로 새로 생긴 줄)가 있으면 단추 바탕이 옅은 남색으로 한 번 반짝 (목록 줄 강조와 같은 움직임)
 */
function TodoButton({ counts, changed, rows, now }) {
  const [open, setOpen] = useState(false)
  const closeDialog = useCallback(() => setOpen(false), [])
  const items = TODO.filter((t) => counts[t.key] > 0)
  const total = items.reduce((a, t) => a + counts[t.key], 0)
  const urgent = counts.urgent > 0
  return (
    <>
      {/* 할 일이 있으면 빨강 경고 단추(옅은 빨강 바탕 · 빨강 테두리 · ! 아이콘 · 빨강 건수). 없으면 평범한 테두리 단추 + 체크 */}
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
        className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border pl-3 pr-2.5 text-[15px] font-semibold shadow-[0_1px_2px_rgba(16,24,40,0.05)] motion-safe:active:translate-y-px ${EASE_COLOR} ${FOCUS} ${total
          ? 'border-red-300 bg-red-50 text-red-700 hover:border-red-400 hover:bg-red-100'
          : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'} ${changed.size ? TODO_FLASH : ''}`}>
        {total
          ? <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-red-600 text-[13px] font-black leading-none text-white">!</span>
          : <OfficeIcon name="check" size={18} className="text-green-700" />}
        확인할 일
        {total > 0 && (
          <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md bg-red-600 px-1.5 text-[14px] font-bold tabular-nums leading-5 text-white">
            <Tick value={total} />
          </span>
        )}
        <span className="sr-only">{total ? `${total}건${urgent ? ', 긴급 모집 있음' : ''}` : ' 없음'}</span>
      </button>
      {open && <TodoDialog items={items} counts={counts} total={total} changed={changed} rows={rows} now={now} onClose={closeDialog} />}
    </>
  )
}

// 판 아이콘 (선 24px). OfficeIcon 에 없는 것만 여기
const TODO_ICON = {
  warn: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  check: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3 2',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
}
const TodoIcon = ({ name, className = '' }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}><path d={TODO_ICON[name]} /></svg>
)

// 판을 열 때 "차라락": 판이 뜬 뒤 카드 · 운송 줄이 위에서부터 차례로 8px 올라오며 나타남 (움직임 줄이기면 바로 다 보임)
const CASCADE = 'motion-safe:animate-[co-up_var(--co-d3)_var(--co-eo)_both]'
const cascade = (i) => ({ animationDelay: `${120 + i * 55}ms` })

/**
 * 확인할 일 판 (모달). 화주 확인 판과 같은 동작: <dialog> showModal · Esc · 바깥 누름으로 닫힘 · 닫히면 열었던 단추로 포커스 · co-dialog-in
 * PC: 화면 위쪽(9vh)에 폭 880px. 휴대폰: 아래에서 올라오는 판
 *   머리: 빨강 ! 타일(할 일이 있을 때) + 제목 · 건수 + 한 줄 설명, 오른쪽 닫기
 *   본문(회색 바닥): 할 일 종류마다 흰 카드 — 왼쪽 상태색 막대 · 아이콘 타일 · 종류 + 건수 칩 · 문장 · [할 일 단추]
 *     카드 아래 [운송 n건 보기 ⌄] 줄 → 누르면 그 종류의 운송 최대 3줄(경로 · 상차 시각 · 요청 번호 · 운송비, 누르면 요청 상세) + "외 n건"이 펼쳐짐 (처음엔 접힘)
 *   열면 제목에 포커스(닫기 단추에 링이 바로 뜨지 않게), 카드는 차례로 나타남(CASCADE)
 *   닫을 때(닫기 · Esc · 바깥): 160ms 동안 흐려지며 살짝 내려간 뒤 사라짐(co-dialog-out). 움직임 줄이기면 바로 닫힘
 */
function TodoDialog({ items, counts, total, changed, rows, now, onClose }) {
  const ref = useRef(null)
  const headRef = useRef(null)
  const titleId = useId()
  const [opener] = useState(() => document.activeElement)
  const [closing, setClosing] = useState(false)
  const [shown, setShown] = useState(() => new Set()) // 운송 줄을 펼친 종류
  const reduced = useReducedMotion()
  const close = () => { if (reduced) onClose(); else setClosing(true) }
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(onClose, 160)
    return () => clearTimeout(timer)
  }, [closing, onClose])
  const toggle = (key) => setShown((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next })
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    headRef.current?.focus()
    return () => {
      if (d?.open) d.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [opener])
  let seq = 0 // 차례 번호 (카드 · 줄 모두)
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => { if (e.target === ref.current) close() }}
      className={`${closing ? 'co-dialog-out pointer-events-none' : 'co-dialog-in'} fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none overflow-hidden rounded-t-2xl bg-white p-0 text-gray-900 shadow-[0_24px_60px_rgba(15,23,42,0.28)] backdrop:bg-slate-950/50 sm:inset-x-0 sm:bottom-auto sm:top-[9vh] sm:mx-auto sm:w-[min(880px,calc(100%-48px))] sm:rounded-2xl`}>
      <div className="flex max-h-[88dvh] flex-col sm:max-h-[82vh]">
        {/* 머리 */}
        <div className="flex items-start gap-3 px-5 pb-4 pt-5 sm:gap-4 sm:px-7 sm:pb-5 sm:pt-6">
          {total > 0
            ? <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-red-50 text-[22px] font-black text-red-600 ring-1 ring-inset ring-red-200">!</span>
            : <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-green-50 text-green-700"><TodoIcon name="check" /></span>}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} ref={headRef} tabIndex={-1} className="flex items-center gap-2.5 text-[22px] font-bold leading-8 outline-none">
              확인할 일
              {total > 0 && <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-red-600 px-2 text-[16px] font-bold tabular-nums leading-none text-white">{total}<span className="sr-only">건</span></span>}
            </h2>
            <p className="mt-1 text-[15px] leading-6 text-gray-600">{total > 0 ? '지금 손봐야 할 운송을 급한 순서로 모았어요. 운송을 누르면 요청 상세로 가요.' : '지금은 손볼 운송이 없어요.'}</p>
          </div>
          <button type="button" onClick={close} aria-label="확인할 일 닫기"
            className={`-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-lg text-gray-600 transition-colors duration-(--co-d1) hover:bg-gray-100 hover:text-gray-900 motion-reduce:transition-none ${FOCUS}`}>
            <OfficeIcon name="x" size={22} />
          </button>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto border-t border-gray-200 bg-[#F7F8FA] px-4 py-4 sm:px-7 sm:py-6">
          {items.length === 0 ? (
            <div className={`flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white px-6 py-14 text-center ${CASCADE}`} style={cascade(0)}>
              <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-green-50 text-green-700"><TodoIcon name="check" /></span>
              <p className="text-[18px] font-bold text-gray-900">지금 확인할 일이 없어요</p>
              <p className="text-[15px] leading-6 text-gray-600">긴급 모집 · 하차 완료 · 상차 지남이 생기면 여기에 모여요.</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((t) => {
                const hit = changed.has(t.key)
                const list = rows.filter((r) => t.pick(r, now)).sort((a, b) => (toMs(a.pickupAt) ?? 0) - (toMs(b.pickupAt) ?? 0))
                const peek = list.slice(0, TODO_PEEK)
                const more = Math.max(0, counts[t.key] - peek.length)
                const open = shown.has(t.key)
                const listId = `todo-list-${t.key}`
                return (
                  <li key={t.key} aria-labelledby={`todo-h-${t.key}`} style={cascade(seq++)}
                    className={`relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${CASCADE} ${hit ? TODO_FLASH : ''}`}>
                    <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${t.bar}`} />
                    <div className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-4 pl-5 pr-4 sm:grid-cols-[48px_minmax(0,1fr)_auto] sm:gap-x-5 sm:py-5 sm:pl-7 sm:pr-6">
                      <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-xl ${t.tile}`}><TodoIcon name={t.icon} className="size-6" /></span>
                      <div className="min-w-0">
                        <h3 id={`todo-h-${t.key}`} className="flex flex-wrap items-center gap-2 text-[18px] font-bold leading-7 text-gray-900">
                          {t.kind}
                          <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[14px] font-bold tabular-nums leading-none ${t.chip}`}><Tick value={counts[t.key]} />건</span>
                        </h3>
                        <p className="mt-0.5 text-[15px] leading-6 text-gray-700">{t.text}</p>
                      </div>
                      <Link to={t.to} className={`${officeBtn(t.btn, 'lg')} col-start-2 justify-self-start sm:col-start-3`}>{t.verb}<OfficeIcon name="right" size={18} /></Link>
                    </div>
                    {peek.length > 0 && (
                      <>
                        {/* 운송 줄 접기 · 펴기: 카드 아래 한 줄 전체가 단추 */}
                        <button type="button" onClick={() => toggle(t.key)} aria-expanded={open} aria-controls={listId}
                          className={`flex min-h-11 w-full items-center justify-between gap-3 border-t border-gray-100 py-2 pl-5 pr-4 text-left text-[14px] font-semibold text-gray-700 transition-colors duration-(--co-d1) hover:bg-gray-50 hover:text-gray-900 motion-reduce:transition-none sm:pl-7 sm:pr-5 ${FOCUS_IN}`}>
                          <span className="tabular-nums">{open ? '운송 접기' : `운송 ${num(counts[t.key])}건 보기`}</span>
                          <Chevron open={open} size={18} />
                        </button>
                        <Collapse id={listId} open={open}>
                          <ul className="border-t border-gray-100 bg-gray-50/50 [&>li:last-child>a]:border-b-0">
                            {peek.map((r) => {
                              const at = toMs(r.pickupAt)
                              return (
                                <li key={r.shipmentId}>
                                  <Link to={`/company/requests/${r.shipmentId}`}
                                    className={`group grid grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-x-3 border-b border-gray-100 py-3 pl-5 pr-3 transition-colors duration-(--co-d1) hover:bg-white motion-reduce:transition-none sm:gap-x-5 sm:pl-7 sm:pr-5 ${FOCUS_IN}`}>
                                    <span className="min-w-0">
                                      <span className="block truncate text-[15px] font-semibold leading-[22px] text-gray-900">{nameOf(r)}</span>
                                      <span className="block text-[14px] leading-5 tabular-nums text-gray-600">{at != null && <>상차 {dayWord(at, now)} {hhmm(at)} · </>}요청 {r.shipmentId}</span>
                                    </span>
                                    <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums text-gray-900">{r.estimatedFare != null ? won(r.estimatedFare) : ''}</span>
                                    <OfficeIcon name="right" size={18} className="text-gray-400 transition-[translate,color] duration-(--co-d1) group-hover:translate-x-0.5 group-hover:text-gray-700 motion-reduce:transition-none" />
                                  </Link>
                                </li>
                              )
                            })}
                            {more > 0 && (
                              <li className="py-3 pl-5 pr-3 text-[14px] tabular-nums text-gray-600 sm:pl-7 sm:pr-5">
                                외 {num(more)}건은 <Link to={t.to} className={`rounded font-semibold text-indigo-700 underline-offset-4 hover:underline ${FOCUS}`}>목록에서 보기</Link>
                              </li>
                            )}
                          </ul>
                        </Collapse>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  )
}

/** 숫자 줄 한 칸: 위 상태색 점 + 이름 (+ 마우스 올리면 오른쪽 화살표), 아래 큰 숫자. 칸 전체가 그 상태 목록 링크 */
function Count({ label, value, tone, to }) {
  return (
    <Link to={to} className={`group flex min-h-[112px] flex-col justify-between gap-2 border-b border-r border-gray-100 px-5 py-4 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-gray-50 motion-reduce:transition-none ${FOCUS_IN}`}>
      <span className="flex items-center gap-2 text-[15px] font-semibold leading-5 text-gray-700">
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${STATUS_TONE[tone]?.dot ?? 'bg-gray-400'}`} />
        {label}
        <OfficeIcon name="right" size={16} className="ml-auto text-gray-400 opacity-0 transition-[opacity,translate] duration-(--co-d1) group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
      </span>
      <span className="whitespace-nowrap text-[26px] font-bold leading-8 tabular-nums text-gray-900 @min-[720px]:text-[32px] @min-[720px]:leading-9">
        <Tick value={value}>{num(value)}</Tick><small className="ml-1 text-[16px] font-semibold text-gray-600">건</small>
      </span>
    </Link>
  )
}
