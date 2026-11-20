import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { cancelRequest, estimateFee, getRequest, getRequestRating, rateDriver } from '../../api/requestApi'
import RatingPanel from '../../components/common/RatingPanel'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, AssignmentBadge, FOCUS, Loading, PendingAcceptBadge, Plate, Sheet, ShipmentBadge } from '../../components/common/ui'
import { RequestRouteCard, RequestCargoCard, RequestConditionsCard, RequestRecruitmentCard } from '../../components/company/RequestPlanPanels'
import { ApplicantsCard, DirectAssignCard } from '../../components/company/RequestApplicants'
import { dateTime, dayLabel, driveMinutes, driveTime, elapsedText, hourMinute, num, perKm, shortAddr, temperatureLabel, toMs, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'
import { useReason } from '../../components/common/useReason'
import { cancelCompanyAssignment } from '../../api/assignmentApi'
import TripProgressCard from '../../components/company/TripProgressCard'
import DriverAvatar from '../../components/common/DriverAvatar'
import ReportCard from '../../components/report/ReportCard'

/*
 * 요청 상세 (화주) — 화주가 궁금한 순서대로
 *   ① 지금 어떤 상황인가 (한 줄 + 상차 · 도착 예상 · 기한)  ② 단계별로 언제 무엇이 됐나 (타임라인)
 *   ③ 누가 오나 · 연락은?  ④ 운송비가 어떻게 나왔나 (항목 그대로)  ⑤ 취소할 수 있나
 * 도착 예상은 서버 값이 아니라 상차(또는 실제 상차) 시각 + 거리로 계산한 대략값 → 항상 "약"
 */
// 자동 새로고침할 상태 (ver18: 운송 중 = PICKED_UP, 하차 완료 = DELIVERED 는 화주 완료 확인 대기)
const ACTIVE = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED']
const HOUR = 3600000

const hhmm = (ms) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
// 밀리초 → "오늘 14:30" / "11.8 (일) 14:30"
const whenMs = (ms) => {
  if (ms == null) return '-'
  const d = new Date(ms)
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${hhmm(ms)}:00`
  return `${dayLabel(iso).text} ${hhmm(ms)}`
}
const when = (s) => whenMs(toMs(s))

const BACK_LINK_CLS = `mb-3 inline-flex items-center gap-1 rounded text-[14px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`
function BackLink() {
  return (
    <Link to="/company/requests" className={BACK_LINK_CLS}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      요청 목록
    </Link>
  )
}

// 요청이 바뀌면(id) 화면 상태를 통째로 새로 시작 → 이전 요청 내용 · 오류 · 요금 구성이 새 주소에 남지 않음
export default function RequestDetailPage() {
  const { id } = useParams()
  return <RequestDetail key={id} id={id} />
}

function RequestDetail({ id }) {
  const location = useLocation()
  // 등록 직후의 서버 응답을 안내용으로 사용합니다. 다른 요청 상세에는 이전 성공 메시지를 표시하지 않습니다.
  const registration = location.state?.registration
  const justRegistered = registration?.shipmentIds?.includes(Number(id))
  const [confirm, confirmDialog] = useConfirm()
  const [askReason, reasonDialog] = useReason()
  const [data, setData] = useState(null)
  const [error, setError] = useState('') // 처음 불러오기 · 직접 누른 새로고침 실패만
  const [cancelError, setCancelError] = useState('') // 취소 실패 → 취소 칸 안에만
  const [retrying, setRetrying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null) // 마지막으로 불러온 시각
  const [now, setNow] = useState(() => Date.now()) // "n분째" 표시용 시계
  const [feeParts, setFeeParts] = useState(null) // 요금 구성 (기존 요금 미리보기 API로 다시 계산)
  const navigate = useNavigate()

  /*
   * 상세 불러오기는 모두 여기로: 가장 마지막에 보낸 요청의 응답만 반영 (새로고침이 겹치면 앞의 응답은 버림)
   * loud: 처음 · 직접 누른 새로고침 → 실패하면 오류 표시, 성공하면 오류 지움
   * 조용히(폴링): 실패해도 화면 · 데이터 · 오류 그대로, 다음 폴링 때 다시
   */
  const seq = useRef(0)
  const pending = useRef(0) // 응답을 기다리는 요청 번호 (0 = 없음)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  // 반환값: 이 응답이 화면에 반영됐는지 (성공 + 가장 마지막 요청)
  const settle = useCallback((my, loud, res, err) => {
    if (pending.current === my) pending.current = 0
    if (!alive.current || my !== seq.current) return false // 더 늦게 보낸 요청이 있음 → 버림
    if (res) {
      setData(res.data)
      setUpdatedAt(Date.now())
      if (loud) { setError(''); setCancelError('') }
      return true
    }
    if (loud) setError(errorMessage(err))
    return false
  }, [])
  const fetchDetail = useCallback((loud) => {
    const my = ++seq.current
    pending.current = my
    return getRequest(id).then((res) => settle(my, loud, res), (err) => settle(my, loud, null, err))
  }, [id, settle])

  useEffect(() => { fetchDetail(true) }, [fetchDetail])

  const reload = () => fetchDetail(true)

  /*
   * 포커스 옮기기 (누른 버튼이 사라지는 경우)
   * - 선정 · 직접 배차 성공: 지원자 칸이 사라짐 → 새로 불러온 뒤 지금 상황 제목("기사님 수락을 기다리는 중")으로
   * - 직접 배차 칸이 권한 없음 · 개인 요청으로 숨겨짐 → 지원자 칸 제목으로
   * 새 상세가 화면에 그려진 뒤(updatedAt 이 바뀐 커밋) 옮김. 불러오기 실패면 옮기지 않음 (다음 폴링이 포커스를 뺏지 않게)
   */
  const nowHeadRef = useRef(null)
  const applicantsHeadRef = useRef(null)
  const focusNowOnLoad = useRef(false)
  const afterAssign = async () => {
    focusNowOnLoad.current = true
    const shown = await fetchDetail(true)
    if (!shown) focusNowOnLoad.current = false
  }
  useEffect(() => {
    if (!focusNowOnLoad.current) return
    focusNowOnLoad.current = false
    nowHeadRef.current?.focus()
  }, [updatedAt])
  const focusApplicants = () => applicantsHeadRef.current?.focus()
  const retry = async () => {
    setRetrying(true)
    await fetchDetail(true)
    if (alive.current) setRetrying(false)
  }

  // 진행 중이면 30초마다 조용히 다시 불러오기 (탭이 안 보이거나 앞 요청이 아직이면 쉼) + 10초마다 시계 갱신
  const status = data?.status
  useEffect(() => {
    if (!ACTIVE.includes(status)) return
    const poll = setInterval(() => {
      if (document.hidden || pending.current) return
      fetchDetail(false)
    }, 30000)
    const tick = setInterval(() => setNow(Date.now()), 10000)
    return () => { clearInterval(poll); clearInterval(tick) }
  }, [fetchDetail, status])

  // 요금 구성: 등록 때와 같은 조건으로 요금 미리보기 API를 한 번 불러 항목별로 보여 줌
  const feeKey = data ? JSON.stringify([data.distanceKm, data.requiredTonnage, data.requiredVehicleType, data.cargoTemperature, data.fragile, data.tripType, data.stops?.length ?? 0, data.urgent]) : null
  useEffect(() => {
    if (!feeKey) return
    let alive = true
    const [distanceKm, requiredTonnage, requiredVehicleType, cargoTemperature, fragile, tripType, stopCount, urgent] = JSON.parse(feeKey)
    estimateFee({ distanceKm, requiredTonnage, requiredVehicleType, cargoTemperature, fragile, tripType, stopCount, urgent })
      .then((res) => alive && setFeeParts(res.data))
      .catch(() => alive && setFeeParts(null))
    return () => { alive = false }
  }, [feeKey])

  // 같은 조건으로 다시 요청: 등록 화면으로 값 넘김
  const onCopy = () => navigate('/company/requests/new', { state: { copy: data } })

  const onCancel = async () => {
    const ok = await confirm({
      title: '이 요청을 취소할까요?',
      desc: '취소하면 기사님 목록에서 바로 사라지고, 되돌릴 수 없어요.',
      rows: [['경로', `${shortAddr(data.pickupAddress)} → ${shortAddr(data.deliveryAddress)}`], ['상차', when(data.pickupAt)], ['운송비', won(data.estimatedFare)]],
      okLabel: '요청 취소',
      cancelLabel: '돌아가기',
      danger: true,
    })
    if (!ok) return
    setCancelError('')
    setBusy(true)
    try {
      await cancelRequest(id)
      await fetchDetail(true)
    } catch (err) {
      if (alive.current) setCancelError(errorMessage(err))
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  /*
   * P3-6b 배차 취소 (출발 전): 사유 판 안에서 서버를 부름 → 403 · 409 문구는 판 안
   * 성공: 다시 불러온 뒤 지금 상황 제목으로 포커스 (afterAssign 과 같은 방법 — 누른 버튼이 사라짐)
   * 409(이미 출발 · 상태 바뀜) 뒤 판을 닫으면 다시 불러옴
   */
  const onCancelAssignment = async (a) => {
    let conflict = false
    const res = await askReason({
      title: '배차를 취소할까요?',
      desc: '기사님께 사유가 전달되고 요청은 다시 공개돼요. 상차 시각이 지났으면 다시 공개되지 않아요.',
      label: '취소 사유',
      okLabel: '배차 취소',
      cancelLabel: '돌아가기',
      danger: true,
      onSubmit: (reason) => cancelCompanyAssignment(data.shipmentId, a.shipmentAssignmentId, reason)
        .catch((err) => { if (err?.response?.status === 409) conflict = true; throw err }),
    })
    if (!alive.current) return
    if (res) await afterAssign()
    else if (conflict) await reload()
  }

  if (!data) {
    if (!error) return <Loading />
    // 처음 불러오기 실패: 오류 + 다시 불러오기 + 목록으로 (빈 판은 그리지 않음)
    return (
      <>
        <BackLink />
        <Alert live>{error}</Alert>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Button variant="outline" busy={retrying} onClick={retry}>다시 불러오기</Button>
          <Link to="/company/requests" className={`rounded text-[14px] font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>요청 목록으로</Link>
        </div>
      </>
    )
  }

  const d = data.assignment
  const canceled = data.status === 'CANCELLED'
  const done = data.status === 'DELIVERED' || data.status === 'COMPLETED' // 하차 완료 이후
  // 도착 예상(약): 실제 상차했으면 그 시각부터, 아니면 상차 예정 시각부터 거리로 계산
  const drive = driveMinutes(data.distanceKm)
  const startMs = toMs(d?.pickedUpAt) ?? toMs(data.pickupAt)
  const arriveMs = startMs != null && drive != null ? startMs + drive * 60000 : null
  const dueMs = toMs(data.deliveryDueAt)
  const overDue = !done && !canceled && arriveMs != null && dueMs != null && arriveMs > dueMs

  return (
    <>
      {confirmDialog}
      {reasonDialog}
      <AppTitle
        back={<BackLink />}
        title={<span className="flex flex-wrap items-center gap-3">{shortAddr(data.pickupAddress)} → {shortAddr(data.deliveryAddress)}
          {/* 선정만 되고 기사님이 아직 수락 전이면 "배차 완료"가 아니라 "수락 대기" (아래 안내 문구와 맞춤) */}
          {data.status === 'ASSIGNED' && data.assignment?.status === 'PENDING'
            ? <PendingAcceptBadge />
            : <ShipmentBadge status={data.status} />}</span>}
        desc={`요청번호 ${data.shipmentId} · ${dateTime(data.requestedAt)} 등록`}
        right={
          <div className="flex flex-wrap gap-2">
            {/* P5-1: 이 요청을 틀로 정기 배송 규칙 만들기 (취소된 요청은 틀로 쓰지 않음) */}
            {!canceled && (
              <Link to={`/company/requests/${data.shipmentId}/recurring`} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3" /></svg>
                정기 배송으로 설정
              </Link>
            )}
            <Button variant="outline" onClick={onCopy}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 8h11v11H8zM5 16V5h11" /></svg>
              같은 조건으로 다시 요청
            </Button>
          </div>
        }
      />
      {/* 직접 누른 새로고침 실패만 여기 (취소 실패는 취소 칸 안) */}
      <Alert live className="mb-4">{error}</Alert>

      {justRegistered && (
        <section role="status" className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
          <p className="font-semibold">모집 {registration.vehicleCount}명 · 차량별 요청 {registration.shipmentIds.length}건 등록이 완료되었습니다.</p>
          <p className="mt-1">아래 상세는 현재 선택한 차량 1대의 화물과 운임입니다.</p>
        </section>
      )}

      {/* ① 지금 상황 + ② 타임라인 */}
      <Sheet className="mb-4">
        <NowBar headRef={nowHeadRef} data={data} now={now} arriveMs={arriveMs} dueMs={dueMs} overDue={overDue} updatedAt={updatedAt} onReload={reload} />
        {!canceled && <Timeline data={data} arriveMs={arriveMs} />}
      </Sheet>

      {/* 입력된 예정·기한과 거리 기반 도착 예상은 의미가 다르므로 별도 카드로 구분합니다. */}
      <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TimeCell label="예정 상차" value={when(data.pickupAt)} />
        {/* 하차 완료 뒤에는 계산한 예상이 아니라 실제 도착 시각 */}
        {done
          ? <TimeCell label="실제 하차" value={when(d?.deliveredAt)} />
          : <TimeCell label="도착 예상 (약)" value={arriveMs != null && !canceled ? whenMs(arriveMs) : '—'} warn={overDue} />}
        <TimeCell label={data.tripType === 'ROUND_TRIP' ? '복귀 기한' : '하차 기한'} value={when(data.deliveryDueAt)} />
      </dl>

      {/* 경로·화물은 넓게, 모집·운임·기사는 옆에 배치하고 좁은 화면에서는 한 열로 표시합니다. */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(320px,1fr)]">
        <div className="space-y-4">
          <RequestRouteCard data={data} when={when} driveTime={driveTime} />
          <RequestCargoCard data={data} />
          <RequestConditionsCard data={data} />
        </div>
        <div className="space-y-4">
          <RequestRecruitmentCard data={data} />
          <FeeCard data={data} parts={feeParts} />

          {/* 배차 대기 동안은 지원자 목록 (+ 회사 요청이면 직접 배차), 배차가 생기면 배차 기사 */}
          {data.status === 'REQUESTED' ? (
            <>
              <ApplicantsCard data={data} now={now} refreshKey={updatedAt} headingRef={applicantsHeadRef} onChanged={reload} onAssigned={afterAssign} />
              <DirectAssignCard data={data} onChanged={reload} onAssigned={afterAssign} onHidden={focusApplicants} />
            </>
          ) : (
            <DriverCard data={data} />
          )}

          <TripProgressCard shipmentId={data.shipmentId} status={data.status} onChanged={reload} />
          {data.status === 'COMPLETED' && <RatingBox id={data.shipmentId} />}
          <CancelCard data={data} busy={busy} error={cancelError} onCancel={onCancel} onCancelAssignment={onCancelAssignment} />
          {/* 3차 C1: 기사님이 수락한 배차가 있으면 신고할 수 있음 (수락 전은 서버가 409) */}
          {d?.acceptedAt && <ReportCard assignmentId={d.shipmentAssignmentId} targetName={d.driverName} />}
        </div>
      </div>
    </>
  )
}

/* ───────────── ① 지금 상황 ───────────── */
function NowBar({ headRef, data, now, arriveMs, dueMs, overDue, updatedAt, onReload }) {
  const d = data.assignment
  const name = d?.driverName ? `${d.driverName} 기사님` : '기사님'
  const waited = toMs(data.requestedAt) != null ? Math.max(0, now - toMs(data.requestedAt)) : null
  const pickMs = toMs(data.pickupAt)

  let head
  let extra = '' // 화면에만 붙는 경과 시간 (live 영역 밖 → 1분마다 다시 읽히지 않음)
  let sub
  let tone = 'bg-indigo-50 text-indigo-700'
  if (data.status === 'CANCELLED') {
    head = '취소된 요청이에요'
    sub = '같은 조건으로 다시 요청하면 경로 · 화물 · 차량이 채워진 채로 시작해요.'
    tone = 'bg-slate-100 text-slate-500'
  } else if (data.status === 'DELIVERED' || data.status === 'COMPLETED') {
    const at = toMs(d?.deliveredAt)
    head = `하차 완료 · ${when(d?.deliveredAt)}`
    sub = at != null && dueMs != null ? (at <= dueMs ? `하차 기한보다 ${elapsedText(dueMs - at)} 먼저 도착했어요.` : `하차 기한보다 ${elapsedText(at - dueMs)} 늦게 도착했어요.`) : '운송이 끝났어요.'
    tone = 'bg-emerald-50 text-emerald-700'
  } else if (data.status === 'REQUESTED') {
    head = '기사님 찾는 중'
    if (waited != null) extra = ` · ${elapsedText(waited)}째`
    sub = '기사님이 지원하면 지원자 목록에서 골라 선정해요. 선정한 기사님이 수락하면 배차가 확정돼요.'
    tone = 'bg-amber-50 text-amber-700'
  } else if (d?.status === 'PENDING') {
    // 선정 · 직접 배차 뒤 기사님 수락 전 (acceptedAt 은 아직 없음)
    head = '기사님 수락을 기다리는 중'
    sub = `${when(d.assignedAt)} 배차 요청 · 상차 예정 ${when(data.pickupAt)}`
    tone = 'bg-amber-50 text-amber-700'
  } else if (d?.pickedUpAt) {
    head = '짐을 싣고 하차지로 가는 중'
    sub = `${when(d.pickedUpAt)} 상차 · 도착은 거리로 계산하면 약 ${arriveMs != null ? whenMs(arriveMs) : '-'}`
  } else if (d?.departedAt) {
    head = `${name}이 상차지로 가는 중`
    sub = `${when(d.departedAt)} 출발 · 상차 예정 ${when(data.pickupAt)}`
  } else {
    head = `${name} 배차 완료 · 출발 전`
    sub = `${when(d?.acceptedAt)} 수락 · 상차 예정 ${when(data.pickupAt)}`
  }

  // 확인이 필요해요: 배차 대기인데 상차가 3시간 안 / 지남 (목록과 같은 규칙)
  let warn = null
  if (data.status === 'REQUESTED' && pickMs != null) {
    if (pickMs <= now) warn = '상차 시각이 지났는데 아직 배차 전이에요. 상차 시각을 미루거나 차종 · 톤수 조건을 넓혀 다시 요청해 보세요.'
    else if (pickMs - now < 3 * HOUR) warn = `상차 ${elapsedText(pickMs - now)} 전인데 아직 배차 전이에요. 조건을 넓히면 더 많은 기사님께 보여요.`
  }

  return (
    <div className="border-b border-slate-100">
      <div className="px-5 py-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg ${tone}`} aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" />
            </svg>
          </span>
          <div className="min-w-0">
            {/* tabIndex -1: 선정 · 직접 배차 뒤 스크립트로 포커스를 옮겨 오는 자리 (Tab 순서에는 안 들어감) */}
            <p ref={headRef} tabIndex={-1} className={`rounded text-[18px] font-bold leading-tight text-slate-900 ${FOCUS}`}><span role="status">{head}</span><span className="text-sm font-normal text-slate-500">{extra}</span></p>
            <p className="mt-1 text-[13px] text-slate-600">{sub}</p>
          </div>
        </div>

      </div>

      {(warn || overDue) && (
        <p className="flex items-start gap-2 border-t border-rose-100 bg-rose-50/60 px-6 py-3 text-[14px] font-semibold text-rose-700">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 8v5M12 16.5v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          {warn ?? '거리로 계산한 도착 예상이 하차 기한보다 늦어요. 받는 분께 미리 알려 두세요. (막힘 · 쉬는 시간은 빠진 대략값)'}
        </p>
      )}

      {ACTIVE.includes(data.status) && updatedAt && (
        <p className="flex items-center gap-2 border-t border-slate-100 px-6 py-2.5 text-[13px] text-slate-500">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          {elapsedText(now - updatedAt) === '방금' ? '방금' : `${elapsedText(now - updatedAt)} 전`} 업데이트 · 30초마다 자동
          <button type="button" onClick={onReload} className={`rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>새로고침</button>
        </p>
      )}
    </div>
  )
}

function TimeCell({ label, value, warn = false }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-5 py-3">
      <dt className="text-[13px] font-semibold text-slate-500">{label}</dt>
      <dd className={`mt-0.5 whitespace-nowrap text-[17px] font-bold tabular-nums ${warn ? 'text-rose-700' : 'text-slate-900'}`}>{value}</dd>
    </div>
  )
}

/* ───────────── ② 타임라인 ───────────── */
// 다음 단계 아래에 쓰는 지금 하는 일
const NEXT_WORD = ['', '기사님 찾는 중', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']

function Timeline({ data, arriveMs }) {
  const d = data.assignment
  const steps = [
    { label: '요청 등록', at: data.requestedAt },
    { label: '기사 수락', at: d?.acceptedAt },
    { label: '출발', at: d?.departedAt },
    { label: '상차', at: d?.pickedUpAt, plan: `예정 ${when(data.pickupAt)}` },
    { label: '하차 완료', at: d?.deliveredAt, plan: arriveMs != null ? `약 ${whenMs(arriveMs)}` : null },
  ]
  const finished = data.status === 'DELIVERED' || data.status === 'COMPLETED' // 타임라인 끝 = 하차 완료
  const curIdx = steps.reduce((a, s, i) => (s.at ? i : a), 0)
  // 배차는 생겼지만 기사님 수락 전(PENDING): "기사 수락" 단계는 찾는 중이 아니라 수락 기다리는 중
  const nextWord = (i) => (i === 1 && d?.status === 'PENDING' ? '수락 기다리는 중' : NEXT_WORD[i])

  return (
    <ol className="grid grid-cols-5 px-3 pb-3 pt-6 sm:px-5" aria-label="진행 단계">
      {steps.map((s, i) => {
        const done = !!s.at
        const cur = i === curIdx && !finished
        const next = i === curIdx + 1 && !finished
        const prev = steps[i - 1]
        // 앞 단계에서 걸린 시간 (둘 다 끝났을 때만)
        const raw = i > 0 && done && prev.at && toMs(s.at) != null && toMs(prev.at) != null ? elapsedText(Math.max(0, toMs(s.at) - toMs(prev.at))) : null
        const gap = raw === '방금' ? '1분 안' : raw
        return (
          <li key={s.label} className="relative text-center" aria-current={cur ? 'step' : undefined}>
            {i > 0 && (
              <>
                <span className={`absolute right-1/2 top-[9px] h-0.5 w-full overflow-hidden ${done ? 'bg-indigo-600' : next ? 'bg-indigo-100' : 'bg-slate-200'}`} aria-hidden="true">
                  {next && <span className="step-flow absolute inset-0" />}
                </span>
                {gap && <span className="absolute right-1/2 top-[-14px] w-full text-center text-[12px] tabular-nums text-slate-500" aria-hidden="true">{gap}</span>}
              </>
            )}
            <span
              className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : next ? 'border-2 border-indigo-300 bg-white' : 'border-2 border-slate-300 bg-white'}`}
              aria-hidden="true"
            >
              {cur && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500 opacity-40 motion-reduce:hidden" />}
              {done && !cur && <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
              {next && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500 motion-reduce:animate-none" />}
            </span>
            <span className={`mt-2 block text-[14px] font-semibold ${done ? 'text-slate-900' : next ? 'text-indigo-700' : 'text-slate-500'}`}>{s.label}</span>
            <span className={`block text-[13px] tabular-nums ${next ? 'font-semibold text-indigo-600' : 'text-slate-600'}`}>
              {s.at ? when(s.at) : next ? <>{nextWord(i)}<span className="step-dots" aria-hidden="true" /></> : (s.plan ?? '대기')}
            </span>
            {/* 낭독기: 걸린 시간은 단계 이름 · 시각 뒤에 문장으로 ("요청 등록 뒤 12분") */}
            {gap && <span className="sr-only">{`${prev.label} 뒤 ${gap}`}</span>}
            {/* 지금 진행 중인 다음 단계가 상차 · 하차면 예정 시각을 한 줄 더 (자리는 항상 잡아 둠 → 줄 높이 같게) */}
            <span className="block h-[18px] text-[12px] tabular-nums text-slate-500">{next && s.plan ? s.plan : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ───────────── ③ 기사 ───────────── */
// 배차 대기(REQUESTED) 동안은 이 칸 대신 지원자 목록(RequestApplicants)이 나옴
function DriverCard({ data }) {
  const d = data.assignment
  if (!d) {
    return (
      <Sheet title="배차 기사" bodyClassName="px-5 py-4">
        <p className="text-[15px] text-slate-600">{data.status === 'CANCELLED' ? '배차되지 않고 취소됐어요.' : '아직 배차된 기사님이 없어요.'}</p>
      </Sheet>
    )
  }
  // 수락 전(PENDING): 기사님이 아직 동의하지 않았으니 연락처는 수락 뒤에
  const pending = d.status === 'PENDING'
  // 배차된 차가 요청 조건에 맞는지 (서버 수락 규칙과 같은 기준: 차종 같음 + 톤수 이상)
  const fits = d.vehicleType && (!data.requiredVehicleType || d.vehicleType === data.requiredVehicleType) && Number(d.tonnage) >= Number(data.requiredTonnage ?? 0)
  const btn = `flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold ${FOCUS}`
  return (
    <Sheet title="배차 기사" right={<AssignmentBadge status={d.status} />} bodyClassName="px-5 py-4">
      <div className="flex items-center gap-3">
        <DriverAvatar url={d.driverProfileImageUrl} name={d.driverName} />
        <div className="min-w-0">
          <p className="text-[18px] font-bold text-slate-900">{d.driverName} 기사님</p>
          <p className="text-[13px] tabular-nums text-slate-500">
            {pending ? <>{when(d.assignedAt)} 배차 요청 · <span className="text-slate-600">기사님 응답 대기{d.acceptDeadline ? ` · ${hourMinute(d.acceptDeadline)}까지` : ''}</span></> : `${when(d.acceptedAt)} 수락`}
          </p>
        </div>
      </div>
      {d.plateNumber && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3">
          <Plate number={d.plateNumber} />
          <span className="text-right text-[14px] font-semibold text-slate-700">{vehicleLabel(d.vehicleType)} {num(d.tonnage, '톤')}</span>
        </div>
      )}
      {d.plateNumber && fits && <p className="mt-2 text-[13px] text-slate-500">요청한 차량 조건({vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')} 이상)에 맞는 차예요.</p>}
      {pending && <p className="mt-4 text-[14px] text-slate-600">기사님이 수락하면 연락처가 보여요.</p>}
      {!pending && d.driverPhone && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a href={`tel:${d.driverPhone}`} className={`${btn} bg-slate-900 text-white hover:bg-slate-800`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
            전화
          </a>
          <a href={`sms:${d.driverPhone}`} className={`${btn} bg-white text-slate-900 ring-1 ring-inset ring-slate-300 hover:bg-slate-50`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z" /></svg>
            문자
          </a>
          <p className="col-span-2 text-center text-[14px] tabular-nums text-slate-600">{d.driverPhone}</p>
        </div>
      )}
    </Sheet>
  )
}

/* ───────────── ④ 운송비 ───────────── */
const FEE_ROW = 'grid grid-cols-[76px_minmax(0,1fr)_96px] items-baseline gap-2 py-1'
const FEE_TERM = 'col-span-2 grid grid-cols-[76px_minmax(0,1fr)] items-baseline gap-2'

function FeeCard({ data, parts }) {
  const unit = perKm(data.estimatedFare, data.distanceKm)
  const rows = parts && [
    ['기본 요금', parts.baseFee, '모든 운송 공통'],
    ['거리 요금', parts.distanceFee, num(data.distanceKm, 'km')],
    ['톤수 요금', parts.tonnageFee, num(data.requiredTonnage, '톤')],
    ['차종 추가', parts.vehicleFee, vehicleLabel(data.requiredVehicleType)],
    ['화물 추가', parts.cargoFee, [temperatureLabel(data.cargoTemperature), data.fragile && '파손 주의'].filter(Boolean).join(' · ')],
    // 경유 · 긴급 · 왕복 할인은 해당될 때만 줄을 보임 (빠뜨리면 줄 합계가 총액과 안 맞음). 할인은 음수로 더함
    ...[
      ['경유 추가', parts.stopFee, `경유지 ${data.stops?.length ?? 0}곳`],
      ['긴급 운송', parts.urgentFee, '기본 · 거리 · 톤수의 20%'],
      ['왕복 할인', -(parts.roundTripDiscount ?? 0), '거리 요금의 20%'],
    ].filter((r) => Number(r[1]) !== 0),
  ]
  const sum = rows ? rows.reduce((a, r) => a + (Number(r[1]) || 0), 0) : 0
  const round = parts?.total != null ? parts.total - sum : 0
  const same = parts?.total == null || parts.total === data.estimatedFare
  return (
    <Sheet title="운송비" right={<span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700">차량 1대 기준</span>} bodyClassName="px-5 py-4">
      <p className="text-[30px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
      <p className="mt-1 text-[13px] text-slate-600">등록 시 계산된 이 차량의 예상 운임{unit ? ` · km당 약 ${won(unit)}` : ''}</p>
      {rows && (
        <dl className="mt-4 border-t border-slate-100 pt-3 text-[14px]">
          {/* 줄마다 dt(항목 + 근거 보조 글자) · dd(금액)만. dt 안을 같은 76px 칸으로 나눠 보이는 자리는 그대로 */}
          {rows.map(([k, v, why]) => (
            <div key={k} className={FEE_ROW}>
              <dt className={FEE_TERM}>
                <span className="text-slate-700">{k}</span>
                <span className="truncate text-[13px] text-slate-500">{v ? why : '해당 없음'}</span>
              </dt>
              <dd className={`text-right tabular-nums ${v ? 'font-semibold text-slate-900' : 'font-normal text-slate-500'}`}>{won(v)}</dd>
            </div>
          ))}
          {round > 0 && (
            <div className={FEE_ROW}>
              <dt className={FEE_TERM}>
                <span className="text-slate-700">끝전</span>
                <span className="text-[13px] text-slate-500">100원 단위 올림</span>
              </dt>
              <dd className="text-right font-semibold tabular-nums text-slate-900">{won(round)}</dd>
            </div>
          )}
          <div className={`${FEE_ROW} mt-2 border-t border-slate-200 pt-2`}>
            <dt className="col-span-2 font-semibold text-slate-900">합계</dt>
            <dd className="text-right font-bold tabular-nums text-slate-900">{won(parts.total ?? sum)}</dd>
          </div>
        </dl>
      )}
      {rows && !same && (
        <p className="mt-3 text-[12px] leading-relaxed text-slate-500">지금 요금표로 다시 계산한 구성이라 확정 금액과 달라요. 받는 금액은 위 확정 금액이에요.</p>
      )}
    </Sheet>
  )
}

/* ───────────── ⑤ 취소 안내 ───────────── */
// 요청 취소 실패 오류는 이 칸 안에만 (칸은 늘 그려 둠 → 새 오류를 낭독기가 확실히 읽음, 오류 없으면 높이 0)
// 실패한 사이 폴링으로 배차됨이 되어 카드 모양이 바뀌어도 오류는 남김
// P3-6b 배차 취소(출발 전 PENDING · ACCEPTED)는 사유 판 → 실패 문구는 판 안
function CancelCard({ data, busy, error, onCancel, onCancelAssignment }) {
  if (data.status === 'COMPLETED' || data.status === 'CANCELLED') return null
  const btn = `mt-3 flex h-11 w-full items-center justify-center rounded-lg bg-white text-[15px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 disabled:opacity-60 ${FOCUS}`
  if (data.status === 'REQUESTED') {
    return (
      <Sheet title="취소" bodyClassName="px-5 py-4">
        <p className="text-[14px] leading-relaxed text-slate-700">배차 전이라 요청을 바로 취소할 수 있어요.</p>
        <Alert live className="mt-3">{error}</Alert>
        <button type="button" onClick={onCancel} disabled={busy} className={btn}>
          {busy ? '취소 중…' : '요청 취소하기'}
        </button>
      </Sheet>
    )
  }
  const a = data.assignment
  const phone = a?.driverPhone
  // 출발 전: 수락 대기(PENDING) · 배차 확정(ACCEPTED) → 배차 취소. 수락 전엔 연락처가 없으니 전화 안내도 없음
  if (a?.status === 'PENDING' || a?.status === 'ACCEPTED') {
    return (
      <Sheet title="취소 · 변경" bodyClassName="px-5 py-4">
        <p className="text-[14px] leading-relaxed text-slate-700">
          {a.status === 'PENDING' ? '기사님이 아직 수락하지 않았어요. 배차를 취소하고 다른 기사님을 찾을 수 있어요.' : (
            <>
              출발 전이라 배차를 취소할 수 있어요. 일정이 바뀐 거라면{' '}
              {phone ? <a href={`tel:${phone}`} className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>먼저 기사님께 연락</a> : '먼저 기사님께 연락'}해 보세요.
            </>
          )}
        </p>
        <Alert live className="mt-3">{error}</Alert>
        <button type="button" onClick={() => onCancelAssignment(a)} className={btn}>배차 취소</button>
      </Sheet>
    )
  }
  // 출발 뒤 (DEPARTED · PICKED_UP · DELIVERED): 앱에서는 취소 못 함
  return (
    <Sheet title="취소 · 변경" bodyClassName="px-5 py-4">
      <p className="text-[14px] leading-relaxed text-slate-700">기사님이 출발한 뒤에는 앱에서 취소할 수 없어요. 기사님께 먼저 연락해 주세요.</p>
      <Alert live className="mt-3">{error}</Alert>
    </Sheet>
  )
}

/* ───────────── P6-3 기사 평가 (완료 확인 뒤) ───────────── */
function RatingBox({ id }) {
  const load = useCallback(() => getRequestRating(id), [id])
  const submit = useCallback((body) => rateDriver(id, body), [id])
  return <RatingPanel load={load} submit={submit} />
}
