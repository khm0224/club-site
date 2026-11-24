import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelRequest, getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, FOCUS_IN, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import ShipmentTable from '../../components/company/ShipmentTable'
import OfficeToast from '../../components/company/OfficeToast'
import { OfficeIcon, Tick } from '../../components/company/OfficeParts'
import { CARD, DELIVERED_TEXT, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { hhmm, isOverdue, nameOf } from '../../components/company/shipmentRow'
import { urgentRecruitingCount } from '../../utils/recruitment'
import { num, toMs, won } from '../../utils/format'

/*
 * 화주 홈 — 3차 시안 화주홈목록 3번 (사무용 겉모양). 위에서부터:
 * 1. 확인할 일 : 긴급 모집(배차 대기 + 상차 12시간 안, 빨강) · 하차 완료(완료 확인 필요, 보라) · 상차 지남 · 배차 전(회색, 곧 자동 취소)
 *    줄마다 큰 건수 + 문장 + 할 일 버튼 (줄 전체가 눌림). 체크 칸은 없음 — 실제 일을 하면 사라짐. 없으면 회색 한 줄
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
          {/* 1. 확인할 일 */}
          <Todo counts={todo} changed={todoChanged} />

          {/* 2. 숫자 줄 */}
          <section ref={kpiRef} aria-label="운송 현황" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(2)}>
            <div className="@container">
              <div className="-mb-px -mr-px grid grid-cols-2 @min-[720px]:grid-cols-3 @min-[960px]:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.7fr)]">
                <Count label="배차 대기" value={summary.requested} to="/company/requests?status=REQUESTED" />
                <Count label="배차됨" value={summary.assigned} to="/company/requests?status=ASSIGNED" />
                <Count label="운송 중" value={summary.pickedUp} to="/company/requests?status=PICKED_UP" />
                <Count label="하차 완료" value={summary.delivered} to="/company/requests?status=DELIVERED" />
                <Count label="이번 달 완료" value={summary.completedThisMonth} to="/company/requests?status=COMPLETED" />
                <div className="grid min-h-[60px] grid-cols-1 content-center gap-x-2 border-b border-r border-gray-100 px-4 py-2 @min-[1180px]:grid-cols-[minmax(0,1fr)_auto] @min-[1180px]:items-center @min-[1180px]:[grid-template-areas:'k_v'_'s_v']">
                  <p className="text-[14px] font-medium leading-5 text-gray-600 @min-[1180px]:[grid-area:k]">이번 달 운송비</p>
                  <p className="whitespace-nowrap text-[24px] font-bold leading-8 tabular-nums text-gray-900 @min-[1180px]:[grid-area:v]">
                    <Tick value={summary.fareThisMonth}>{num(summary.fareThisMonth)}</Tick><small className="ml-0.5 text-[14px] font-medium text-gray-600">원</small>
                  </p>
                  <p className="text-[14px] leading-5 text-gray-600 @min-[1180px]:[grid-area:s]">완료 확인한 운송 기준</p>
                </div>
              </div>
            </div>
          </section>

          {/* 3. 오늘 · 내일 운송 */}
          <section aria-labelledby="soon-h" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(3)}>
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
    key: 'urgent', kind: '긴급 모집', text: '상차까지 12시간이 안 남았는데 아직 기사가 없어요', verb: '요청 보기', to: '/company/requests?status=REQUESTED', btn: 'danger',
    row: 'bg-red-50 hover:bg-red-100/70', flash: 'motion-safe:bg-red-50', num: 'text-red-700', label: 'text-red-700',
  },
  {
    key: 'delivered', kind: '하차 완료', text: '하차가 끝났어요. 완료 확인이 필요해요', verb: '완료 확인하러 가기', to: '/company/requests?status=DELIVERED', btn: 'outline',
    row: 'bg-violet-50 hover:bg-violet-100/70', flash: 'motion-safe:bg-violet-50', num: DELIVERED_TEXT, label: DELIVERED_TEXT,
  },
  {
    key: 'overdue', kind: '상차 지남 · 배차 전', text: '상차 시각이 지났는데 배차가 안 됐어요', verb: '요청 보기', to: '/company/requests?status=REQUESTED', btn: 'outline',
    row: 'bg-white hover:bg-gray-50', flash: 'motion-safe:bg-white', num: 'text-gray-900', label: 'text-gray-700',
  },
]
// 자동 확인으로 건수가 바뀐(새로 생긴) 줄: 목록 줄과 같은 강조 (2.4초 옅은 남색 → 원래 바탕, 움직임 줄이기면 3초 그대로 뒤 원래 바탕)
const TODO_FLASH = 'motion-safe:animate-[co-flash_2.4s_var(--co-eio)_both] motion-reduce:bg-indigo-50'

/** 확인할 일: 건수가 있는 것만, 제목 옆에 전체 건수. 없으면 조용한 회색 한 줄 (할 일이 있는 날이 눈에 띄게) */
function Todo({ counts, changed }) {
  const items = TODO.filter((t) => counts[t.key] > 0)
  const total = items.reduce((a, t) => a + counts[t.key], 0)
  if (items.length === 0) {
    return (
      <p className={`mt-5 flex min-h-10 items-center gap-2 text-[15px] font-medium leading-6 text-gray-700 ${ENTER}`} style={enterDelay(1)}>
        <OfficeIcon name="check" size={18} />지금 확인할 일이 없어요
      </p>
    )
  }
  const urgent = counts.urgent > 0
  return (
    <section aria-labelledby="todo-h" className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
      <h2 id="todo-h" className="flex flex-wrap items-center gap-2.5 border-b border-gray-200 px-5 py-3 text-[18px] font-bold leading-7 text-gray-900">
        확인할 일
        <span className={`inline-flex h-[26px] items-center rounded-md px-2 text-[15px] font-bold tabular-nums leading-5 ${urgent ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-900'}`}>
          <Tick value={total} />건{urgent && <span className="sr-only">, 긴급 모집 있음</span>}
        </span>
      </h2>
      <ul className="@container">
        {items.map((t) => {
          const hit = changed.has(t.key)
          return (
            <li key={t.key} className={`relative grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-gray-100 px-5 py-3 last:border-b-0 transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none @min-[560px]:grid-cols-[64px_minmax(0,1fr)_auto] ${hit ? `${t.flash} ${TODO_FLASH}` : t.row}`}>
              <p id={`todo-n-${t.key}`} className={`whitespace-nowrap text-[24px] font-bold leading-8 tabular-nums ${t.num}`}>
                <Tick value={counts[t.key]} /><small className="ml-0.5 text-[14px] font-semibold">건</small>
              </p>
              <p id={`todo-t-${t.key}`} className="min-w-0">
                <span className={`block text-[14px] font-semibold leading-5 ${t.label}`}>{t.kind}</span>
                <span className="block text-[15px] font-semibold leading-[22px] text-gray-900">{t.text}</span>
              </p>
              <Link to={t.to} aria-describedby={`todo-t-${t.key} todo-n-${t.key}`}
                className={`${officeBtn(t.btn, 'lg')} col-start-2 justify-self-start after:absolute after:inset-0 after:content-[''] @min-[560px]:col-start-3`}>
                {t.verb}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** 숫자 줄 한 칸: 이름 왼쪽 + 숫자 오른쪽 (본문이 좁으면 위아래) */
function Count({ label, value, to }) {
  return (
    <Link to={to} className={`flex min-h-[60px] flex-col justify-center border-b border-r border-gray-100 px-4 py-2 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-gray-50 motion-reduce:transition-none @min-[1180px]:flex-row @min-[1180px]:items-center @min-[1180px]:justify-between @min-[1180px]:gap-2 ${FOCUS_IN}`}>
      <span className="text-[14px] font-medium leading-5 text-gray-600">{label}</span>
      <span className="whitespace-nowrap text-[24px] font-bold leading-8 tabular-nums text-gray-900">
        <Tick value={value}>{num(value)}</Tick><small className="ml-0.5 text-[14px] font-medium text-gray-600">건</small>
      </span>
    </Link>
  )
}
