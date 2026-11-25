import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelAssignment, changeAssignment, getCurrentAssignments, getPendingAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, Loading } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import TripButton from './trip-row/TripButton'
import TripHead from './trip-row/TripHead'
import { BTN_PRIMARY } from './trip-row/tripStyle'
import DaySummary from './ongoing/DaySummary'
import PendingLink from './ongoing/PendingLink'
import PendingSection from './ongoing/PendingSection'
import RunCard from './ongoing/RunCard'
import { DriverVehicleReturns } from '../../components/common/VehicleLoanPanel'
import UpdatedLine from './ongoing/UpdatedLine'
import useVisits from './ongoing/useVisits'
import { ROLE, isFinal, sortCards, targetOf } from './ongoing/trip'

/*
 * 기사: 진행 중인 운송 (04 D-05). 시안: Claude outputs/3차_계획서/시안/기사진행중.html (배차 콘솔 모양)
 * 카드마다 맨 위 "다음 할 일 + 마감", 그 아래 큰 버튼 하나 (단계와 상관없이 같은 자리 · 같은 버튼):
 *   출발하기 → 상차지 도착했어요 → 상차 완료 → (경유지 도착했어요 → 경유지 완료) → 하차지 도착했어요 → 하차 완료
 *   (왕복은 그 뒤 복귀지 도착했어요 → 복귀 완료). 마지막 완료(편도 하차 · 왕복 복귀)는 확인 판 없이 버튼 위 경고 한 줄
 * 카드 순서: 운행 중(출발 · 상차) 먼저 (최근 출발 먼저), 그다음 출발 전을 상차 시각 순
 * 30초마다 조용히 다시 불러옴(화주 취소 등 반영). 탭이 안 보이거나 버튼 처리 중이면 쉼, 화면에 돌아오면 바로 한 번
 * 데이터: getCurrentAssignments() / changeAssignment(id, 'depart') / 출발 전 취소 cancelAssignment(id, reason) (사유 판, P3-6b)
 * P4-5: 출발 뒤에는 지점(getVisits · arriveVisit · completeVisit, ongoing/useVisits)으로 도착 · 완료
 *   지점 처리 중에도 busyRef 를 잡아 자동 새로고침이 끼어들지 않게
 * P3-5 수락 대기 (getPendingAssignments, 진행 중 목록과 같이 불러옴). 운행 카드가 있으면 카드 아래 + 맨 위 주황 바로가기 한 줄,
 *   없으면 맨 위. 불러오기가 실패해도 진행 중 목록은 그대로, 칸 안에 한 줄 + 다시 시도
 *   수락 뒤: 둘 다 다시 불러와 카드가 진행 중 목록으로 → 그 카드 머리글로 포커스 (없으면 페이지 제목)
 *   거절 뒤: 다시 불러와 수락 대기 제목으로 포커스 (칸이 없어지면 페이지 제목)
 * 포커스: 단계가 바뀌고 카드가 남으면 큰 버튼에 그대로, 카드가 빠지면 다음 카드 → 이전 카드 → 페이지 제목
 */
// 키 = 배차 상태 (assignmentStatus). 출발 전에만 배차 단계 버튼, 출발 뒤는 지점 버튼
const NEXT = {
  ACCEPTED: { step: 'depart', label: '출발하기' },
}
// 처리 결과 한 줄 (화면 낭독기용 상태 줄). complete(마지막 완료) · cancel 은 카드가 목록에서 빠짐
const DONE_MSG = {
  depart: '출발로 바꿨어요',
  pickup: '상차 완료로 바꿨어요',
  stop: '경유지 작업을 마쳤어요',
  delivery: '하차를 마쳤어요. 복귀지로 가요.',
  complete: '운송을 마쳤어요',
  cancel: '배차를 취소했어요',
}
// 처리는 됐는데 목록을 다시 못 받았을 때 화면에 먼저 반영할 값
const AFTER = { depart: ['DEPARTED', 'departedAt'], pickup: ['PICKED_UP', 'pickedUpAt'] }
const LEAVES = ['complete', 'cancel']
// 지점 완료 → 처리 이름 (TripServiceImpl complete: PICKUP = 상차 완료, 편도 DELIVERY · RETURN = 마지막)
const visitStep = (d, v) => (v.visitRole === 'PICKUP' ? 'pickup' : v.visitRole === 'STOP' ? 'stop' : isFinal(d, v) ? 'complete' : 'delivery')
// 받은 시각 (렌더 밖에서만 부름)
const stamp = () => Date.now()
// 서버와 같은 모양의 지금 시각 "2026-11-09T14:02:00" (한국 시간 문자열)
const localIso = () => {
  const t = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}:${p(t.getSeconds())}`
}
const headingId = (id) => `ongoing-h-${id}`
const btnId = (id) => `ongoing-go-${id}`
const errorId = (id) => `ongoing-err-${id}`
const DECISION_MSG = { accepted: '배차를 수락했어요. 진행 중으로 옮겼어요.', rejected: '배차를 거절했어요.' }

export default function OngoingPage() {
  const [list, setList] = useState(null)
  const [loadError, setLoadError] = useState('') // 처음 불러오기 실패 (목록이 아직 없을 때만) → 다시 불러오기
  const [retrying, setRetrying] = useState(false)
  const [stale, setStale] = useState(false) // 자동 · 수동 새로고침 실패 → "연결이 끊겨 다시 시도 중이에요"
  const [actionError, setActionError] = useState(null) // { id, msg } 버튼 처리 실패 → 그 카드 안에
  const [pageError, setPageError] = useState('') // 실패했는데 카드가 이미 빠졌을 때만 맨 위에
  const [statusMsg, setStatusMsg] = useState('') // 화면 낭독기 상태 줄
  const [busyId, setBusyId] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [focusReq, setFocusReq] = useState(null) // { target: shipmentAssignmentId | 'head' | 'pending' } 또는 { btn: id } (카드가 남을 때 큰 버튼)
  const [pending, setPending] = useState([]) // 수락 대기 배차 (실패하면 마지막으로 받은 것 그대로)
  const [pendingError, setPendingError] = useState(false) // 수락 대기 불러오기 실패 → 칸 안에 한 줄 + 다시 시도
  const [pendingRetrying, setPendingRetrying] = useState(false)
  const [now, setNow] = useState(() => Date.now()) // "○분 전 배차" · 남은 시간 (1분마다)
  const [askReason, reasonDialog] = useReason({ tone: 'console' })
  const busyRef = useRef(null) // 자동 새로고침이 버튼 처리 중간에 끼어들지 않게
  const seqRef = useRef(0) // 요청 번호: 가장 마지막 요청의 응답만 화면에 씀
  const listRef = useRef(null) // 콜백 안에서 지금 목록을 읽기 위한 사본
  const aliveRef = useRef(true)
  const headRef = useRef(null)
  const pendingHeadRef = useRef(null)
  const visits = useVisits(list)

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
    const next = sortCards(cur.value.data)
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

  // 30초마다 조용히 새로고침, 탭이 다시 보이면 바로 한 번 (처리 중이면 쉼)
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

  // 포커스 옮기기: 카드가 남으면 큰 버튼, 빠졌으면 다음 카드 머리글 → 이전 카드 → 페이지 제목
  useEffect(() => {
    if (!focusReq) return
    const el = focusReq.btn != null ? document.getElementById(btnId(focusReq.btn)) ?? document.getElementById(headingId(focusReq.btn))
      : focusReq.target === 'head' ? headRef.current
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

  // 버튼 처리 시작 (출발 · 지점 도착 · 지점 완료 공통): 이미 처리 중이면 false (두 번 누름 막기)
  const lock = (id, label) => {
    if (busyRef.current != null) return false
    busyRef.current = id
    seqRef.current++ // 이미 떠난 자동 새로고침 응답은 버림 (처리 전 상태로 되돌아가지 않게)
    setBusyId(id)
    setActionError(null)
    setPageError('')
    setStatusMsg(`${label} 처리 중…`)
    return true
  }

  // 출발 (배차 단계)
  const run = async (d, step, label) => {
    const id = d.shipmentAssignmentId
    if (!lock(id, label)) return
    const before = listRef.current ?? []
    let failMsg = null
    try { await changeAssignment(id, step) } catch (err) { failMsg = errorMessage(err) }
    await settleStep(id, step, before, failMsg)
  }

  // 지점 도착: 성공하면 받은 지점 목록으로 바로 바뀜 (배차 목록은 그대로). 실패하면 지점을 다시 불러오고 문구는 카드 안
  const arriveRun = async (d, v) => {
    const id = d.shipmentAssignmentId
    const place = (ROLE[v.visitRole] ?? ROLE.STOP).place
    if (!lock(id, `${place} 도착`)) return
    const failMsg = await visits.arrive(id, v)
    if (!aliveRef.current) return
    busyRef.current = null
    setBusyId(null)
    if (failMsg) {
      setStatusMsg('')
      setActionError({ id, msg: failMsg })
      return
    }
    setStatusMsg(`${place} 도착으로 바꿨어요`)
    setFocusReq({ btn: id })
  }

  // 지점 완료: 지점을 다시 불러온 뒤 배차 목록도 다시 (상차 완료 · 마지막 완료면 배차 상태가 바뀜)
  const completeRun = async (d, v, body) => {
    const id = d.shipmentAssignmentId
    if (!lock(id, (ROLE[v.visitRole] ?? ROLE.STOP).done)) return
    const before = listRef.current ?? []
    const failMsg = await visits.complete(id, v, body)
    if (!aliveRef.current) return
    await settleStep(id, visitStep(d, v), before, failMsg)
  }

  // 버튼 처리 뒤 공통 (run · completeRun · cancelRun): busyRef 가 잡힌 채로 들어와서 여기서 풂
  const settleStep = async (id, step, before, failMsg) => {
    // 성공이든 실패든 서버 상태로 다시 맞춤 (실패 이유가 화주 취소 등일 수 있어서)
    let next = await fetchList()
    if (!aliveRef.current) return
    if (!failMsg && !next) {
      // 처리는 됐는데 목록을 못 받음 → 화면에 먼저 반영 (다음 자동 새로고침에서 서버 값으로 맞춰짐)
      const cur = listRef.current ?? []
      next = AFTER[step]
        ? cur.map((x) => (x.shipmentAssignmentId === id ? { ...x, assignmentStatus: AFTER[step][0], [AFTER[step][1]]: localIso() } : x))
        : LEAVES.includes(step) ? cur.filter((x) => x.shipmentAssignmentId !== id) : cur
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
    if (stillHere) { setFocusReq({ btn: id }); return }
    const i = before.findIndex((x) => x.shipmentAssignmentId === id)
    const order = [...before.slice(i + 1), ...before.slice(0, Math.max(0, i)).reverse()]
    const target = order.find((x) => now.some((y) => y.shipmentAssignmentId === x.shipmentAssignmentId))
    setFocusReq({ target: target ? target.shipmentAssignmentId : 'head' })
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

  const goPending = () => {
    const el = pendingHeadRef.current
    if (!el) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
  }

  const cards = (list ?? []).map((d) => {
    const entry = visits.map[d.shipmentAssignmentId]
    return { d, entry, tg: targetOf(d, entry?.visits) }
  })
  const hasCards = cards.length > 0
  const showPending = pending.length > 0 || pendingError
  const pendingSection = (cls) => (
    <PendingSection
      className={cls}
      pending={pending}
      error={pendingError}
      retrying={pendingRetrying}
      onRetry={retryPending}
      now={now}
      onDone={onDecision}
      onBusy={(pid, b) => { busyRef.current = b ? `pending-${pid}` : null }}
      headRef={pendingHeadRef}
    />
  )

  return (
    <>
      {reasonDialog}
      <div ref={headRef} tabIndex={-1} className={`rounded-none ${FOCUS}`}>
        <TripHead title="진행 중" count={list ? list.length : null} desc="지금 할 일을 맨 위 큰 버튼으로 처리해요." />
      </div>
      {/* 처리 중 · 처리 결과 한 줄 (늘 그려 둔 상태 줄) */}
      <p role="status" className="sr-only">{statusMsg}</p>
      {/* 처리에 실패했는데 그 카드가 이미 빠진 경우만 여기 (나머지는 카드 안) */}
      <Alert live tone="console" className="mt-4">{pageError}</Alert>
      <DriverVehicleReturns refreshKey={updatedAt} />
      {!list && (
        <Alert live tone="console" className="mt-4">
          {loadError && (
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <TripButton busy={retrying} onClick={retry}>{retrying ? '불러오는 중…' : '다시 불러오기'}</TripButton>
            </span>
          )}
        </Alert>
      )}
      {!list && !loadError && <Loading tone="console" />}

      {/* 운행 카드가 있으면 수락 대기는 카드 아래, 맨 위엔 바로가기 한 줄만 */}
      {hasCards && pending.length > 0 && <PendingLink pending={pending} onGo={goPending} />}
      {list && !hasCards && showPending && pendingSection('mt-5')}
      {list && !hasCards && pending.length > 0 && (
        <p className="mt-4 text-[17px] font-bold text-neutral-700">수락하면 여기서 운행을 시작해요.</p>
      )}
      {list && !hasCards && pending.length === 0 && (
        <div className="mt-5">
          <Empty tone="console" title="진행 중인 운송이 없어요" desc="요청 찾기에서 지원할 요청을 골라 보세요."
            action={<Link to="/driver/open" className={BTN_PRIMARY}>요청 찾기</Link>} />
        </div>
      )}

      {hasCards && (
        <div className="mt-4 space-y-5">
          {cards.map(({ d, entry, tg }) => {
            const id = d.shipmentAssignmentId
            const busy = busyId === id
            const next = NEXT[d.assignmentStatus]
            return (
              <RunCard
                key={id}
                d={d}
                tg={tg}
                entry={entry}
                now={now}
                busy={busy}
                error={actionError?.id === id ? actionError.msg : ''}
                ids={{ heading: headingId(id), btn: btnId(id), error: errorId(id) }}
                onDepart={() => { if (next) run(d, next.step, next.label) }}
                onArrive={(v) => arriveRun(d, v)}
                onComplete={(v, body) => completeRun(d, v, body)}
                onReload={() => visits.load(id)}
                onCancel={() => cancelRun(d)}
              />
            )
          })}
        </div>
      )}
      {cards.length >= 2 && <DaySummary cards={cards} />}
      {hasCards && showPending && pendingSection('mt-7')}

      {list && (hasCards || pending.length > 0) && updatedAt && (
        <UpdatedLine at={updatedAt} stale={stale} disabled={busyId != null} onRefresh={() => fetchList()} />
      )}
    </>
  )
}
