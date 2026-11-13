import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelAssignment, changeAssignment, getCurrentAssignments, getPendingAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, AssignmentBadge, CargoTag, Empty, FOCUS, InfoRow, LineIcon, Loading, MapLink, PageHead, RouteLines } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { agoText, areaShort, dateTime, dayLabel, driveTime, elapsedText, num, toMs, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'
import { useReason } from '../../components/common/useReason'
import VisitPanel from '../../components/driver/VisitPanel'
import AssignmentDecision from '../../components/driver/AssignmentDecision'

/*
 * 기사: 진행 중인 운송. 버튼 하나로 다음 단계(출발 → 상차 → 하차)로 넘깁니다.
 * 운행 중에 보는 화면이라 "지금 할 일" 판을 단계 바로 아래, 크게 둔다.
 * 지금 가야 할 곳(상차 전이면 상차지, 상차 뒤면 하차지)에 길찾기 버튼.
 * 30초마다 조용히 다시 불러옴(화주 취소 등 반영). 탭이 안 보이거나 버튼 처리 중이면 쉼, 화면에 돌아오면 바로 한 번
 * 맨 위 "오늘 할 일" 요약 띠: 진행 중 건수 · 오늘 상차 · 다음 일정 · 운송비 합계 (받아 온 목록으로 계산, 추가 호출 없음)
 * 넓은 PC에선 카드 안을 두 칸으로 (왼쪽 할 일 / 오른쪽 경로 · 정보)
 * 데이터: getCurrentAssignments() / changeAssignment(id, step) 그대로, 출발 전 취소만 cancelAssignment(id, reason) (사유 판, P3-6b)
 * P4-5: 출발 뒤(DEPARTED · PICKED_UP)에는 버튼 하나 대신 지점 목록(VisitPanel)에서 지점마다 도착 · 완료
 * P3-5: 맨 위 "수락 대기" 칸 (getPendingAssignments, 진행 중 목록과 같이 불러옴). 있을 때만 보임
 *   카드 = 어디서 온 배차(지원 선정 · 회사 배차) · ○분 전 배차 · 경로(시도 시군구) · 상차 · 차량 · 운송비 + [배차 수락] [거절]
 *   수락 대기 불러오기가 실패해도 진행 중 목록은 그대로, 칸 안에 조용한 한 줄 + 다시 시도
 *   수락 뒤: 둘 다 다시 불러와 카드가 진행 중 목록으로 → 그 카드 제목으로 포커스 (없으면 페이지 제목)
 *   거절 뒤: 다시 불러와 수락 대기 제목으로 포커스 (칸이 없어지면 페이지 제목)
 */
// 키 = 배차 상태 (assignmentStatus). ver18: 확정 = ACCEPTED, 하차 완료 = DELIVERED (화주 완료 확인은 P4)
const NEXT = {
  ACCEPTED: { step: 'depart', label: '출발하기', desc: '상차지로 출발할 때 눌러 주세요.' },
}
const STEPS = [['ACCEPTED', '수락', 'acceptedAt'], ['DEPARTED', '출발', 'departedAt'], ['PICKED_UP', '상차', 'pickedUpAt'], ['DELIVERED', '하차', 'deliveredAt']]
// 다음 단계 아래에 쓰는 지금 하는 일
const NEXT_WORD = ['', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']
// 처리 결과 한 줄 (화면 낭독기용 상태 줄). 하차 완료 · 배차 취소는 카드가 목록에서 빠짐
const DONE_MSG = { depart: '출발로 바꿨어요', pickup: '상차 완료로 바꿨어요', complete: '운송을 마쳤어요', cancel: '배차를 취소했어요' }
// 처리는 됐는데 목록을 다시 못 받았을 때 화면에 먼저 반영할 값
const AFTER = { depart: ['DEPARTED', 'departedAt'], pickup: ['PICKED_UP', 'pickedUpAt'] }
// 받은 시각 (렌더 밖에서만 부름)
const stamp = () => Date.now()
// 서버와 같은 모양의 지금 시각 "2026-11-09T14:02:00" (한국 시간 문자열)
const localIso = () => {
  const t = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}:${p(t.getSeconds())}`
}
// 최근에 수락한 운송이 맨 위 (빈 응답이어도 깨지지 않게)
const newestFirst = (arr) => [...(Array.isArray(arr) ? arr : [])].sort((a, b) => b.shipmentAssignmentId - a.shipmentAssignmentId)
// 단계 시각: 오늘이면 시각만, 다른 날이면 날짜까지 ("11.8 14:30")
const stepTime = (s) => (dayLabel(s).today ? dateTime(s).split(' ')[1] : dateTime(s))
const headingId = (id) => `ongoing-h-${id}`
const errorId = (id) => `ongoing-err-${id}`
const pendingHeadingId = (id) => `pending-h-${id}`
const SOURCE = { APPLICATION: '지원 선정', DIRECT: '회사 배차' }
const DECISION_MSG = { accepted: '배차를 수락했어요. 진행 중으로 옮겼어요.', rejected: '배차를 거절했어요.' }

export default function OngoingPage() {
  const [list, setList] = useState(null)
  const [loadError, setLoadError] = useState('') // 처음 불러오기 실패 (목록이 아직 없을 때만) → 다시 불러오기
  const [retrying, setRetrying] = useState(false)
  const [stale, setStale] = useState(false) // 자동 · 수동 새로고침 실패 → 점 멈춤 + "연결이 끊겨 다시 시도 중"
  const [actionError, setActionError] = useState(null) // { id, msg } 버튼 처리 실패 → 그 카드 안에
  const [pageError, setPageError] = useState('') // 실패했는데 카드가 이미 빠졌을 때만 맨 위에
  const [statusMsg, setStatusMsg] = useState('') // 화면 낭독기 상태 줄
  const [busyId, setBusyId] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [focusReq, setFocusReq] = useState(null) // { target: shipmentAssignmentId | 'head' | 'pending' } 카드가 빠진 뒤 옮길 곳
  const [pending, setPending] = useState([]) // 수락 대기 배차 (실패하면 마지막으로 받은 것 그대로)
  const [pendingError, setPendingError] = useState(false) // 수락 대기 불러오기 실패 → 칸 안에 한 줄 + 다시 시도
  const [pendingRetrying, setPendingRetrying] = useState(false)
  const [now, setNow] = useState(() => Date.now()) // "○분 전 배차" (1분마다)
  const [confirm, confirmDialog] = useConfirm()
  const [askReason, reasonDialog] = useReason()
  const busyRef = useRef(null) // 자동 새로고침이 버튼 처리 중간에 끼어들지 않게
  const seqRef = useRef(0) // 요청 번호: 가장 마지막 요청의 응답만 화면에 씀
  const listRef = useRef(null) // 콜백 안에서 지금 목록을 읽기 위한 사본
  const aliveRef = useRef(true)
  const headRef = useRef(null)
  const pendingHeadRef = useRef(null)

  const putList = useCallback((next) => {
    listRef.current = next
    setList(next)
  }, [])

  // 목록 불러오기 (처음 · 다시 불러오기 · 새로고침 · 30초 자동 · 버튼 처리 뒤 모두 여기로)
  // 반환: 새 목록, 실패했거나 더 새 요청에 밀렸으면 null
  const fetchList = useCallback(async () => {
    const seq = ++seqRef.current
    // 수락 대기는 같이 불러오되 실패해도 진행 중 목록에는 영향 없음
    const [cur, pend] = await Promise.allSettled([getCurrentAssignments(), getPendingAssignments()])
    if (!aliveRef.current || seq !== seqRef.current) return null
    if (pend.status === 'fulfilled') {
      setPending(Array.isArray(pend.value.data) ? pend.value.data : [])
      setPendingError(false)
    } else {
      setPendingError(true)
    }
    if (cur.status === 'rejected') {
      // 아직 목록이 없으면 안내 + 다시 불러오기, 이미 있으면 화면은 그대로 두고 연결 끊김 표시
      if (listRef.current == null) setLoadError(errorMessage(cur.reason))
      else setStale(true)
      return null
    }
    const next = newestFirst(cur.value.data)
    putList(next)
    setUpdatedAt(stamp())
    setLoadError('')
    setStale(false)
    return next
  }, [putList])

  useEffect(() => {
    aliveRef.current = true
    // 첫 불러오기. fetchList 안의 setState 는 모두 응답 뒤라 콜백에서 시작 (효과 본문에서 바로 부르지 않음)
    Promise.resolve().then(fetchList)
    return () => { aliveRef.current = false }
  }, [fetchList])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  // 30초마다 조용히 새로고침, 탭이 다시 보이면 바로 한 번
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || busyRef.current != null) return
      fetchList()
    }
    const poll = setInterval(refresh, 30000)
    const onShow = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [fetchList])

  const retry = async () => {
    setRetrying(true)
    const next = await fetchList()
    if (!aliveRef.current) return
    setRetrying(false)
    // 성공하면 버튼이 사라지므로 포커스를 페이지 제목으로 (실패면 버튼에 그대로 남음)
    if (next) setFocusReq({ target: 'head' })
  }

  // 카드가 빠진 뒤: 다음 카드 제목으로, 없으면 이전 카드, 그것도 없으면 페이지 제목으로 포커스
  useEffect(() => {
    if (!focusReq) return
    const el = focusReq.target === 'head' ? headRef.current
      : focusReq.target === 'pending' ? pendingHeadRef.current ?? headRef.current
      : document.getElementById(headingId(focusReq.target)) ?? headRef.current
    el?.focus()
  }, [focusReq])

  // 카드 안 오류가 화면 밖이면 그 자리까지만 스크롤 (움직임 줄이기면 바로)
  useEffect(() => {
    if (!actionError) return
    const el = document.getElementById(errorId(actionError.id))
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top >= 80 && r.bottom <= window.innerHeight) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [actionError])

  // 수락 대기 다시 시도 (진행 중 목록도 같이 새로 받음)
  const retryPending = async () => {
    setPendingRetrying(true)
    await fetchList()
    if (aliveRef.current) setPendingRetrying(false)
  }

  // 수락 · 거절 · 그사이 바뀜(409 · 404) 뒤: 둘 다 다시 불러오고 포커스 · 상태 줄
  const onDecision = async (id, result, msg) => {
    setActionError(null)
    setPageError('')
    await fetchList()
    if (!aliveRef.current) return
    if (result === 'stale') {
      setStatusMsg('')
      setPageError(msg || '배차 상태가 바뀌었어요. 목록을 새로 불러왔어요.')
      setFocusReq({ target: 'pending' })
      return
    }
    setStatusMsg(DECISION_MSG[result])
    setFocusReq({ target: result === 'accepted' ? id : 'pending' })
  }

  // ask: 확인 판 내용 (없으면 바로 실행)
  const run = async (d, step, label, ask) => {
    if (busyRef.current != null) return
    if (ask && !(await confirm(ask))) return
    if (busyRef.current != null) return
    const id = d.shipmentAssignmentId
    busyRef.current = id
    seqRef.current++ // 이미 떠난 자동 새로고침 응답은 버림 (처리 전 상태로 되돌아가지 않게)
    setBusyId(id)
    setActionError(null)
    setPageError('')
    setStatusMsg(`${label} 처리 중…`)
    const before = listRef.current ?? []
    let failMsg = null
    try { await changeAssignment(id, step) } catch (err) { failMsg = errorMessage(err) }
    await settleStep(id, step, before, failMsg)
  }

  // 버튼 처리 뒤 공통 (run · cancelRun): busyRef 가 잡힌 채로 들어와서 여기서 풂
  const settleStep = async (id, step, before, failMsg) => {
    // 성공이든 실패든 서버 상태로 다시 맞춤 (실패 이유가 화주 취소 등일 수 있어서)
    let next = await fetchList()
    if (!aliveRef.current) return
    if (!failMsg && !next) {
      // 처리는 됐는데 목록을 못 받음 → 화면에 먼저 반영 (다음 자동 새로고침에서 서버 값으로 맞춰짐)
      const cur = listRef.current ?? []
      next = AFTER[step]
        ? cur.map((x) => (x.shipmentAssignmentId === id ? { ...x, assignmentStatus: AFTER[step][0], [AFTER[step][1]]: localIso() } : x))
        : cur.filter((x) => x.shipmentAssignmentId !== id)
      putList(next)
    }
    const now = next ?? listRef.current ?? []
    const stillHere = now.some((x) => x.shipmentAssignmentId === id)
    busyRef.current = null
    setBusyId(null)
    if (failMsg) {
      setStatusMsg('')
      if (stillHere) setActionError({ id, msg: failMsg })
      else { setPageError(failMsg); setFocusReq({ target: 'head' }) }
      return
    }
    setStatusMsg(DONE_MSG[step])
    if (!stillHere) {
      const i = before.findIndex((x) => x.shipmentAssignmentId === id)
      const order = [...before.slice(i + 1), ...before.slice(0, Math.max(0, i)).reverse()]
      const target = order.find((x) => now.some((y) => y.shipmentAssignmentId === x.shipmentAssignmentId))
      setFocusReq({ target: target ? target.shipmentAssignmentId : 'head' })
    }
  }

  /*
   * P3-6b 출발 전 배차 취소: 사유 판 안에서 서버를 부름 (실패 문구는 판 안, 판은 열린 채)
   * 보내는 순간부터 run 과 같은 잠금(busyRef · seq · busyId) → 성공하면 settleStep 으로 카드가 빠지고 포커스 이동
   * 실패한 뒤 판을 닫으면 조용히 다시 불러옴 (화주 취소 등으로 바뀌었을 수 있어서). 카드가 사라졌으면 제목으로 포커스
   */
  const cancelRun = async (d) => {
    if (busyRef.current != null) return
    const id = d.shipmentAssignmentId
    let before = null
    let failed = false
    const res = await askReason({
      title: '배차를 취소할까요?',
      desc: '화주에게 사유가 전달되고 요청은 다른 기사님께 다시 열려요.',
      label: '취소 사유',
      okLabel: '배차 취소',
      cancelLabel: '돌아가기',
      danger: true,
      onSubmit: async (reason) => {
        if (busyRef.current != null && busyRef.current !== id) throw Object.assign(new Error('busy'), { response: { data: { message: '다른 처리가 끝난 뒤 다시 눌러 주세요.' } } })
        busyRef.current = id
        seqRef.current++ // 이미 떠난 자동 새로고침 응답은 버림
        setBusyId(id)
        setActionError(null)
        setPageError('')
        setStatusMsg('배차 취소 처리 중…')
        before = listRef.current ?? []
        try {
          return await cancelAssignment(id, reason)
        } catch (err) {
          failed = true
          busyRef.current = null
          setBusyId(null)
          setStatusMsg('')
          throw err
        }
      },
    })
    if (res) { await settleStep(id, 'cancel', before, null); return }
    if (!failed || busyRef.current != null) return
    const next = await fetchList()
    if (aliveRef.current && next && !next.some((x) => x.shipmentAssignmentId === id)) setFocusReq({ target: 'head' })
  }

  return (
    <>
      {confirmDialog}
      {reasonDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.ongoing} />}
        tile="bg-sky-100 text-sky-700"
        group="일감"
        title="진행 중"
        count={list ? list.length : null}
        desc="수락한 운송을 단계대로 처리해요. 버튼 하나로 다음 단계로 넘어가요."
        headingRef={headRef}
      />
      {/* 처리 중 · 처리 결과 한 줄 (늘 그려 둔 상태 줄) */}
      <p role="status" className="sr-only">{statusMsg}</p>
      {/* 처리에 실패했는데 그 카드가 이미 빠진 경우만 여기 (나머지는 카드 안) */}
      <Alert live className="mb-4">{pageError}</Alert>
      {!list && (
        <Alert live className="mb-4">
          {loadError && (
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <Button variant="outline" busy={retrying} onClick={retry}>{retrying ? '불러오는 중…' : '다시 불러오기'}</Button>
            </span>
          )}
        </Alert>
      )}
      {list && (list.length > 0 || pending.length > 0) && updatedAt && (
        <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            {!stale && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${stale ? 'bg-slate-400' : 'bg-emerald-500'}`} />
          </span>
          <UpdatedAgo at={updatedAt} stale={stale} />
          <button type="button" onClick={() => fetchList()} disabled={busyId != null} className={`rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 disabled:opacity-60 ${FOCUS}`}>새로고침</button>
        </p>
      )}
      {(pending.length > 0 || pendingError) && (
        <section aria-labelledby="pending-head" className="mb-6">
          <h2 id="pending-head" ref={pendingHeadRef} tabIndex={-1} className={`mb-3 flex items-baseline gap-2 rounded text-[18px] font-bold text-slate-900 ${FOCUS}`}>
            수락 대기
            {pending.length > 0 && <span className="text-[15px] font-semibold tabular-nums text-slate-600">{pending.length}건</span>}
          </h2>
          {pendingError && (
            <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-slate-600">
              수락 대기 배차를 불러오지 못했어요.
              <button type="button" onClick={retryPending} aria-busy={pendingRetrying || undefined} className={`inline-flex h-11 items-center rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 aria-busy:cursor-progress ${FOCUS}`}>
                {pendingRetrying ? '불러오는 중…' : '다시 시도'}
              </button>
            </p>
          )}
          <div className="space-y-3">
            {pending.map((p) => (
              <PendingCard key={p.shipmentAssignmentId} p={p} now={now} onDone={(result, msg) => onDecision(p.shipmentAssignmentId, result, msg)} onBusy={(b) => { busyRef.current = b ? `pending-${p.shipmentAssignmentId}` : null }} />
            ))}
          </div>
        </section>
      )}
      {list && list.length > 0 && <TodaySummary list={list} />}
      {!list && !loadError && <Loading />}
      {list && list.length === 0 && pending.length > 0 && (
        <p className="text-[15px] text-slate-600">수락하면 여기서 운행을 시작해요.</p>
      )}
      {list && list.length === 0 && pending.length === 0 && (
        <Empty title="진행 중인 운송이 없어요" desc="요청 찾기에서 지원할 요청을 골라 보세요."
          action={<Link to="/driver/open" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>요청 찾기</Link>} />
      )}
      <div className="space-y-5">
        {list?.map((d) => {
          const next = NEXT[d.assignmentStatus]
          const idx = STEPS.findIndex(([s]) => s === d.assignmentStatus)
          const busy = busyId === d.shipmentAssignmentId
          const toPickup = d.assignmentStatus === 'ACCEPTED' || d.assignmentStatus === 'DEPARTED' // 아직 상차 전
          return (
            <article key={d.shipmentAssignmentId} aria-labelledby={headingId(d.shipmentAssignmentId)} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* 머리: 상태 + 요금 */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <AssignmentBadge status={d.assignmentStatus} />
                  <h2 id={headingId(d.shipmentAssignmentId)} tabIndex={-1} className={`mt-2 rounded text-[14px] text-slate-600 ${FOCUS}`}>{d.companyName ?? '화주'} · 운송번호 {d.shipmentId}</h2>
                  {d.plateNumber && <p className="mt-0.5 text-[14px] text-slate-600">내 차량 <b className="font-semibold text-slate-800">{d.plateNumber}</b></p>}
                </div>
                <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight text-slate-900">{won(d.estimatedFare)}</p>
              </div>

              {/* 넓은 PC(1280px↑): 왼쪽 = 단계 · 지금 할 일 / 오른쪽 = 경로 · 받는 분 · 화물 (오른쪽이 비지 않게) */}
              <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
              <div className="xl:pb-6">
              {/* 단계: 지금 단계는 빛이 퍼지고, 다음 단계로 가는 선 위로 빛이 흐름 */}
              <ol className="grid grid-cols-4 px-3 pt-5 sm:px-6" aria-label="진행 단계">
                {STEPS.map(([s, label, key], i) => {
                  const done = i <= idx
                  const cur = i === idx
                  const nxt = i === idx + 1
                  return (
                    <li key={s} className="relative text-center" aria-current={cur ? 'step' : undefined}>
                      {i > 0 && (
                        <span className={`absolute right-1/2 top-[9px] h-0.5 w-full overflow-hidden ${done ? 'bg-indigo-600' : nxt ? 'bg-indigo-100' : 'bg-slate-200'}`} aria-hidden="true">
                          {nxt && <span className="step-flow absolute inset-0" />}
                        </span>
                      )}
                      <span
                        className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${
                          cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : nxt ? 'border-2 border-indigo-300 bg-white' : 'border-2 border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {cur && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500 opacity-40 motion-reduce:hidden" />}
                        {done && !cur && <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
                        {nxt && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500 motion-reduce:animate-none" />}
                      </span>
                      <span className={`mt-2 block text-[14px] font-semibold ${done ? 'text-slate-900' : nxt ? 'text-indigo-700' : 'text-slate-500'}`}>
                        {label}<span className="sr-only"> {cur ? '지금' : done ? '완료' : '남음'}</span>
                      </span>
                      <span className={`block text-[12px] tabular-nums ${nxt ? 'font-semibold text-indigo-600' : 'text-slate-600'}`}>
                        {d[key] ? stepTime(d[key]) : nxt ? <>{NEXT_WORD[i]}<span className="step-dots" aria-hidden="true" /></> : ' '}
                      </span>
                    </li>
                  )
                })}
              </ol>

              {/* 이 카드의 버튼 처리 실패 (늘 그려 둔 칸에 문구만 넣고 뺌) */}
              <Alert live className="mx-4 mt-5 sm:mx-6">
                {actionError?.id === d.shipmentAssignmentId && <span id={errorId(d.shipmentAssignmentId)} className="block scroll-mt-20">{actionError.msg}</span>}
              </Alert>

              {/* 출발 뒤: 지점별 도착 · 완료 (P4-5) */}
              {(d.assignmentStatus === 'DEPARTED' || d.assignmentStatus === 'PICKED_UP') && (
                <VisitPanel assignmentId={d.shipmentAssignmentId} onChanged={fetchList} />
              )}
              {d.assignmentStatus !== 'ACCEPTED' && <p className="mx-4 mt-2 text-center text-[13px] text-slate-500 sm:mx-6">출발 후에는 배차를 취소할 수 없어요.</p>}

              {/* 지금 할 일 */}
              {next && (
                <div className="mx-4 mt-5 rounded-lg bg-indigo-700 p-4 text-white sm:mx-6 sm:p-5">
                  <p className="text-[13px] font-semibold text-indigo-200">지금 할 일</p>
                  <p className="mt-0.5 text-[17px] font-bold">{next.desc}</p>
                  {/* 처리 중에도 disabled 를 쓰지 않음 → 포커스가 버튼에 남음. 두 번 누름은 run 이 막음 */}
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    aria-busy={busy || undefined}
                    onClick={() => { if (!busy) run(d, next.step, next.label, next.step === 'complete' ? { title: '하차 완료 처리할까요?', desc: '짐을 다 내렸는지 확인해 주세요. 완료하면 되돌릴 수 없어요.', rows: [['하차지', d.deliveryAddress], ['받는 분', d.deliveryContactName ?? '-']], okLabel: '하차 완료' } : null) }}
                    className="mt-3 flex h-14 w-full items-center justify-center rounded-lg bg-white text-[18px] font-bold text-indigo-800 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-700 aria-disabled:opacity-60 aria-busy:cursor-progress motion-reduce:transition-none"
                  >
                    {busy ? '처리 중…' : next.label}
                  </button>
                  {d.assignmentStatus === 'ACCEPTED' && (
                    <button type="button" className="mt-1 h-11 w-full rounded text-[14px] font-semibold text-indigo-100 underline underline-offset-4 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-700 aria-disabled:opacity-60" aria-disabled={busy || undefined}
                      onClick={() => { if (!busy) cancelRun(d) }}>배차 취소</button>
                  )}
                  {d.assignmentStatus !== 'ACCEPTED' && <p className="mt-2 text-center text-[13px] text-indigo-200">출발 후에는 배차를 취소할 수 없어요.</p>}
                </div>
              )}

              </div>
              {/* 오른쪽(넓은 PC): 경로 · 받는 분 · 화물 */}
              <div className="xl:border-l xl:border-slate-100 xl:pb-1">
              {/* 경로: 지금 가야 할 곳에만 길찾기 */}
              <div className="mx-5 mt-5 sm:mx-6">
                <RouteLines
                  from={d.pickupAddress}
                  to={d.deliveryAddress}
                  fromSub={`상차 ${dateTime(d.pickupAt)}`}
                  toSub={`도착 기한 ${dateTime(d.deliveryDueAt)}`}
                  fromAction={toPickup ? <MapLink addr={d.pickupAddress} /> : null}
                  toAction={!toPickup ? <MapLink addr={d.deliveryAddress} /> : null}
                />
              </div>

              {/* 받는 분 + 화물 */}
              <dl className="mt-5 border-t border-slate-100 xl:border-b-0">
                <InfoRow w={88} label="받는 분">
                  <span className="flex flex-wrap items-center gap-3">
                    {d.deliveryContactName ?? '-'}
                    {d.deliveryContactPhone && (
                      <a href={`tel:${d.deliveryContactPhone}`} className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold text-indigo-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                        전화
                      </a>
                    )}
                  </span>
                </InfoRow>
                <InfoRow w={88} label="운행 거리">
                  <span className="tabular-nums">
                    {num(d.distanceKm, 'km')}
                    {driveTime(d.distanceKm) && <span className="ml-2 text-[15px] font-normal text-slate-500">상차지 → 하차지 {driveTime(d.distanceKm)}</span>}
                  </span>
                </InfoRow>
                <InfoRow w={88} label="화물"><span className="flex flex-wrap items-center gap-3"><CargoTag type={d.cargoType} temperature={d.cargoTemperature} fragile={d.fragile} size="sm" /><span className="text-slate-600">{num(d.cargoWeightKg, 'kg')}</span></span></InfoRow>
                <InfoRow w={88} label="요청 사항">{d.notes ?? '-'}</InfoRow>
              </dl>
              </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

/**
 * 수락 대기 카드 한 장: 어디서 온 배차 · ○분 전 배차 / 경로(시도 시군구) / 상차 · 차량 / 운송비
 * + 응답 기한 한 줄 (10번 #16) + [배차 수락] [거절]
 */
function PendingCard({ p, now, onDone, onBusy }) {
  const route = `${areaShort(p.pickupSido, p.pickupSigungu)} → ${areaShort(p.deliverySido, p.deliverySigungu)}`
  const when = agoText(p.assignedAt, now, '배차')
  return (
    <article aria-labelledby={pendingHeadingId(p.shipmentAssignmentId)} className="rounded-lg border border-slate-200 bg-white px-5 py-4 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-slate-600">
            {SOURCE[p.source] ?? '배차'}{p.companyName ? ` · ${p.companyName}` : ''}{when ? ` · ${when}` : ''}
          </p>
          <h3 id={pendingHeadingId(p.shipmentAssignmentId)} className="mt-1 text-[17px] font-bold leading-snug text-slate-900">{route}</h3>
          <p className="mt-1 text-[14px] text-slate-600">
            상차 <span className="tabular-nums">{dateTime(p.pickupAt)}</span>
            {p.plateNumber && <> · 차량 <b className="font-semibold text-slate-800">{p.plateNumber}</b></>}
          </p>
        </div>
        <p className="shrink-0 text-[20px] font-bold leading-tight tabular-nums text-slate-900">{won(p.estimatedFare)}</p>
      </div>
      <div className="mt-4">
        <AssignmentDecision
          assignmentId={p.shipmentAssignmentId}
          summary={{ route, pickupAt: p.pickupAt, plateNumber: p.plateNumber, fare: p.estimatedFare }}
          deadline={p.acceptDeadline}
          name={route}
          onDone={onDone}
          onBusy={onBusy}
        />
      </div>
    </article>
  )
}

/**
 * "n분 전 업데이트" 글자만 10초마다 다시 그림 (페이지 전체가 다시 그려지지 않게)
 * stale: 마지막 새로고침이 실패함
 */
function UpdatedAgo({ at, stale }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 10000)
    const onShow = () => { if (!document.hidden) setNow(Date.now()) }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  if (stale) return '연결이 끊겨 다시 시도 중'
  const ago = elapsedText(Math.max(0, now - at))
  return `${ago === '방금' ? '방금' : `${ago} 전`} 업데이트 · 30초마다 자동`
}

/**
 * 오늘 할 일 요약 띠 — 지금 들고 있는 일감만으로 계산
 * 다음 일정: 상차 전이면 상차 시각, 상차 뒤면 도착 기한 중 가장 이른 것
 * 운송비 합계는 화주가 낸 운송비 기준 (기사 지급액과 다를 수 있어 "운송비"로 표시)
 */
function TodaySummary({ list }) {
  const beforePickup = (d) => d.assignmentStatus === 'ACCEPTED' || d.assignmentStatus === 'DEPARTED'
  const todayPickups = list.filter((d) => beforePickup(d) && dayLabel(d.pickupAt).today).length
  const nexts = list
    .map((d) => ({ d, at: beforePickup(d) ? d.pickupAt : d.deliveryDueAt, kind: beforePickup(d) ? '상차' : '도착 기한' }))
    .filter((x) => toMs(x.at) != null)
    .sort((a, b) => toMs(a.at) - toMs(b.at))
  const next = nexts[0]
  const total = list.reduce((sum, d) => sum + (d.estimatedFare ?? 0), 0)
  const cells = [
    ['진행 중', `${list.length}건`],
    ['오늘 상차', `${todayPickups}건`],
    ['다음 일정', next ? `${dayLabel(next.at).text} ${dateTime(next.at).split(' ')[1] ?? ''} ${next.kind}` : '-'],
    ['운송비 합계', won(total)],
  ]
  return (
    <section aria-label="오늘 할 일 요약" className="mb-5 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-4">
      {cells.map(([k, v], i) => (
        <div key={k} className={`px-5 py-4 ${i % 2 ? 'border-l border-slate-100' : ''} ${i >= 2 ? 'border-t border-slate-100 lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
          <p className="text-[13px] font-medium text-slate-500">{k}</p>
          <p className={`mt-1 truncate font-bold tabular-nums text-slate-900 ${i === 2 ? 'text-[16px] sm:text-[17px]' : 'text-[20px]'}`}>{v}</p>
        </div>
      ))}
    </section>
  )
}
