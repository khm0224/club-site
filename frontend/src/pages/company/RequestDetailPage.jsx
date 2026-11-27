import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { cancelRequest, confirmRequest, estimateFee, getRequest, getRequestRating, rateDriver } from '../../api/requestApi'
import RatingPanel from '../../components/common/RatingPanel'
import VehicleLoanPanel from '../../components/common/VehicleLoanPanel'
import { errorMessage } from '../../api/axios'
import { Alert, FOCUS, Loading } from '../../components/common/ui'
import { ApplicantsCard, DirectAssignCard } from '../../components/company/RequestApplicants'
import { shortAddr, toMs, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'
import { useReason } from '../../components/common/useReason'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { cancelCompanyAssignment } from '../../api/assignmentApi'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import OfficeToast from '../../components/company/OfficeToast'
import DetailHeader from '../../components/company/detail/DetailHeader'
import NowCard from '../../components/company/detail/NowCard'
import RouteCard from '../../components/company/detail/RouteCard'
import { CargoCard, FareCard, TimesCard } from '../../components/company/detail/InfoCards'
import PaymentCard from '../../components/company/detail/PaymentCard'
import { DetailFooter, DriverCard, NextCard } from '../../components/company/detail/SideCards'
import { AUTO_MSG, arriveOf, nowText, phaseOf, whenMs } from '../../components/company/detail/detailText'
import { useRequestVisits } from '../../components/company/detail/useRequestVisits'
import { useBoxWide } from '../../components/company/detail/useBoxWide'

/*
 * 요청 상세 (화주) — 3차 시안 화주요청상세 (사무용). 첫 화면에 상태 · 기사 · 전화 · 운송비
 * 머리: 이 건 이름(없으면 경로) + 상태 + 긴급 / 경로 · km · 운행 시간 / 요청 번호 · 등록 · 묶음 n대 중 k번째 [다른 차 보기]
 * 왼쪽: ① 지금(제목 · 경고 · 단계 6개 · 30초 자동) ② 시각 3칸 ③ 경로(지점 진행 포함) ④ 화물 · 조건 (본문 1360 이상이면 ③ | ④)
 * 오른쪽(360): 다음 할 일(하차 완료 [완료 확인] · 완료 평가) → 기사(배차 대기면 지원자 + 바로 배차) → 운송비 → 글자 버튼 줄
 * 도착 예상은 서버 값이 아니라 상차(또는 실제 상차) 시각 + 거리로 계산한 대략값 → 항상 "약"
 * 자동 확인(30초)으로 단계가 넘어가면 단계 · 제목 · 상태가 바뀌는 움직임 + 오른쪽 아래 알림. 포커스는 옮기지 않음
 */
// 자동 새로고침할 상태 (ver18: 운송 중 = PICKED_UP, 하차 완료 = DELIVERED 는 화주 완료 확인 대기)
const ACTIVE = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED']
const LEAVE_MS = 200 // 할 일 판이 사라지는 시간 (--co-d2)

function BackLink() {
  return (
    <Link to="/company/requests" className={`-ml-1 inline-flex min-h-10 items-center gap-1 rounded px-1 text-[15px] font-semibold text-gray-600 hover:text-gray-900 ${FOCUS}`}>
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
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const [askReason, reasonDialog] = useReason({ skin: 'office' })
  const { refreshCounts } = useLayoutMe() // 틀(사이드바) 상태 건수: 취소 · 선정 · 직접 배차 · 배차 취소 · 완료 확인 뒤 다시
  const [data, setData] = useState(null)
  const [error, setError] = useState('') // 처음 불러오기 · 직접 누른 새로고침 실패만
  const [cancelError, setCancelError] = useState('') // 취소 실패 → 맨 아래 글자 버튼 줄 안에만
  const [retrying, setRetrying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null) // 마지막으로 불러온 시각
  const [now, setNow] = useState(() => Date.now()) // "n분째" 표시용 시계
  const [feeParts, setFeeParts] = useState(null) // 요금 구성 (기존 요금 미리보기 API로 다시 계산)
  const [toast, setToast] = useState(null) // 오른쪽 아래 알림 (화면 표시만 — 바뀐 내용은 지금 제목 role=status 가 읽음)
  const [spin, setSpin] = useState(0) // [새로고침] 아이콘 한 바퀴
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [leaving, setLeaving] = useState(false) // 완료 확인 뒤 할 일 판이 사라지는 중
  const reduced = useReducedMotion()
  const [boxRef, wide] = useBoxWide(900) // 본문 900 이상이면 두 열 (예전 container 900 과 같은 기준)
  // P4-5 지점 진행 (예전 TripProgressCard): 경로 판 지점 줄 + 왕복 하차 · 복귀 단계. 처음 + 상태가 바뀔 때 (data 전에는 부르지 않음)
  const { visits, error: visitsError } = useRequestVisits(id, data?.status)
  const navigate = useNavigate()

  /*
   * 상세 불러오기는 모두 여기로: 가장 마지막에 보낸 요청의 응답만 반영 (새로고침이 겹치면 앞의 응답은 버림)
   * loud: 처음 · 직접 누른 새로고침 → 실패하면 오류 표시, 성공하면 오류 지움
   * 조용히(폴링): 실패해도 화면 · 데이터 · 오류 그대로, 다음 폴링 때 다시
   * 단계(phaseOf)가 바뀌었으면 알림: 직접 한 일(선정 · 취소 등)은 그 문구, 아니면 자동 확인 문구
   */
  const seq = useRef(0)
  const pending = useRef(0) // 응답을 기다리는 요청 번호 (0 = 없음)
  const alive = useRef(true)
  const phaseRef = useRef(null)
  const actionMsg = useRef(null)
  const toastSeq = useRef(0)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  // 반환값: 이 응답이 화면에 반영됐는지 (성공 + 가장 마지막 요청)
  const settle = useCallback((my, loud, res, err) => {
    if (pending.current === my) pending.current = 0
    if (!alive.current || my !== seq.current) return false // 더 늦게 보낸 요청이 있음 → 버림
    if (res) {
      const ph = phaseOf(res.data)
      if (phaseRef.current && phaseRef.current !== ph) {
        toastSeq.current += 1
        setToast({ id: toastSeq.current, text: actionMsg.current ?? AUTO_MSG[ph] })
      }
      actionMsg.current = null
      phaseRef.current = ph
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
  const onReloadClick = () => { setSpin((n) => n + 1); reload() }

  /*
   * 포커스 옮기기 (누른 버튼이 사라지는 경우)
   * - 선정 · 직접 배차 · 배차 취소 · 요청 취소 · 완료 확인 성공: 새로 불러온 뒤 지금 상황 제목으로
   * - 직접 배차 칸이 권한 없음 · 개인 요청으로 숨겨짐 → 지원자 칸 제목으로
   * 새 상세가 화면에 그려진 뒤(updatedAt 이 바뀐 커밋) 옮김. 불러오기 실패면 옮기지 않음 (다음 폴링이 포커스를 뺏지 않게)
   */
  const nowHeadRef = useRef(null)
  const applicantsHeadRef = useRef(null)
  const focusNowOnLoad = useRef(false)
  const afterAssign = async () => {
    refreshCounts() // 선정 · 직접 배차 · 배차 취소 성공 뒤 (모두 여기로)
    if (!actionMsg.current) actionMsg.current = AUTO_MSG.PENDING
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
  const feeKey = data ? JSON.stringify([data.distanceKm, data.requiredTonnage, data.requiredVehicleType, data.cargoTemperature, data.fragile, data.tripType, data.stops?.length ?? 0, data.urgentSurcharge ?? data.urgent]) : null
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
      rows: [['경로', `${shortAddr(data.pickupAddress)} → ${shortAddr(data.deliveryAddress)}`], ['상차', whenMs(toMs(data.pickupAt), Date.now())], ['운송비', won(data.estimatedFare)]],
      okLabel: '요청 취소',
      cancelLabel: '돌아가기',
      danger: true,
    })
    if (!ok) return
    setCancelError('')
    setBusy(true)
    try {
      await cancelRequest(id)
      refreshCounts()
      actionMsg.current = '요청을 취소했어요'
      focusNowOnLoad.current = true
      const shown = await fetchDetail(true)
      if (!shown) focusNowOnLoad.current = false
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
    if (res) {
      actionMsg.current = '배차를 취소했어요'
      await afterAssign()
    } else if (conflict) await reload()
  }

  // P4-5 하차 완료 뒤 완료 확인 (예전 운행 진행 판에서 옮김): 확인 중… → 할 일 판이 사라짐 → 다시 불러와 평가 판 · 알림
  const onConfirmDone = async () => {
    setConfirmBusy(true)
    setConfirmError('')
    try {
      await confirmRequest(data.shipmentId)
      refreshCounts()
      if (!alive.current) return
      setLeaving(true)
      if (!reduced) await new Promise((r) => setTimeout(r, LEAVE_MS))
      actionMsg.current = AUTO_MSG.COMPLETED
      focusNowOnLoad.current = true
      const shown = await fetchDetail(true)
      if (!shown) focusNowOnLoad.current = false
    } catch (err) {
      if (alive.current) setConfirmError(errorMessage(err))
    } finally {
      if (alive.current) { setConfirmBusy(false); setLeaving(false) }
    }
  }

  if (!data) {
    if (!error) return <Loading />
    // 처음 불러오기 실패: 오류 + 다시 불러오기 + 목록으로 (빈 판은 그리지 않음)
    return (
      <>
        <BackLink />
        <Alert live className="mt-2">{error}</Alert>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry} className={officeBtn('outline')}>{retrying ? '불러오는 중…' : '다시 불러오기'}</button>
          <Link to="/company/requests" className={`inline-flex min-h-10 items-center rounded px-1 text-[15px] font-semibold text-gray-700 underline underline-offset-4 hover:text-gray-900 ${FOCUS}`}>요청 목록으로</Link>
        </div>
      </>
    )
  }

  const arriveMs = arriveOf(data)
  const { late } = nowText(data, now, arriveMs, visits)
  const requested = data.status === 'REQUESTED'
  // 판들: 두 열 · 한 열이 같은 판을 순서만 바꿔 씀
  const nowCard = <NowCard data={data} now={now} arriveMs={arriveMs} visits={visits} headRef={nowHeadRef} updatedAt={updatedAt} spin={spin} onReload={onReloadClick} />
  const timesCard = <TimesCard data={data} now={now} arriveMs={arriveMs} late={late} delay={2} />
  const pair = (
    <div className="flex flex-col gap-4 @min-[1360px]:grid @min-[1360px]:grid-cols-2 @min-[1360px]:items-start">
      <RouteCard data={data} now={now} visits={visits} error={visitsError} delay={3} onDeliveryTimeChange={reload} />
      <CargoCard data={data} delay={3} />
    </div>
  )
  const nextCard = data.status === 'DELIVERED' ? <NextCard busy={confirmBusy} error={confirmError} leaving={leaving} onConfirm={onConfirmDone} />
    : data.status === 'COMPLETED' ? <RatingBox id={data.shipmentId} /> : null
  // 배차 대기 동안은 지원자 목록 (+ 회사 요청이면 직접 배차), 배차가 생기면 배차 기사
  const whoCard = requested ? (
    <section aria-labelledby="apl-h" className={`overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
      <ApplicantsCard data={data} now={now} refreshKey={updatedAt} headingRef={applicantsHeadRef} onChanged={reload} onAssigned={afterAssign} />
      <DirectAssignCard data={data} onChanged={reload} onAssigned={afterAssign} onHidden={focusApplicants} />
    </section>
  ) : (
    <DriverCard data={data} now={now} delay={data.status === 'DELIVERED' || data.status === 'COMPLETED' ? 2 : 1} />
  )
  // fee 브랜치: 운송비 아래 결제 판 (선불 입금 대기면 운송비 위로 올려 먼저 보이게)
  const payCard = <PaymentCard data={data} delay={3} />
  const fareCard = data.payment?.method === 'PREPAID' && data.payment?.status === 'WAITING'
    ? <>{payCard}<FareCard data={data} parts={feeParts} delay={3} /></>
    : <><FareCard data={data} parts={feeParts} delay={3} />{payCard}</>
  const footer = <DetailFooter data={data} busy={busy} error={cancelError} onCancel={onCancel} onCancelAssignment={onCancelAssignment} />

  return (
    <div ref={boxRef} className="@container">
      {confirmDialog}
      {reasonDialog}
      <DetailHeader data={data} now={now} onCopy={onCopy} />
      {/* 직접 누른 새로고침 실패만 여기 (취소 실패는 맨 아래 줄 안) */}
      <Alert live className="mt-3">{error}</Alert>

      {justRegistered && (
        <section role="status" className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-[15px] leading-[22px] text-indigo-950">
          <p className="font-semibold">모집 {registration.vehicleCount}명 · 차량별 요청 {registration.shipmentIds.length}건 등록이 완료되었습니다.</p>
          <p className="mt-0.5">아래 상세는 현재 선택한 차량 1대의 화물과 운임입니다.</p>
        </section>
      )}

      {/* 회사 제공 차량 (ggm: 운송 계획별 회사 차량 예약). 등록 완료 안내와 같은 모양 */}
      {data.providedVehicle && (
        <section aria-label="회사 제공 차량" className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-[15px] leading-[22px] text-indigo-950">
          <p className="font-semibold">회사 제공 차량 · <span className="tabular-nums">{data.providedVehicle.plate}</span></p>
          <p className="mt-0.5">{vehicleLabel(data.providedVehicle.type)} · {data.providedVehicle.tonnage}톤 · {data.status === 'CANCELLED' ? '요청 취소로 예약 해제 (이력)'
            : data.providedVehicle.active === false ? '예약 종료 (이력)' : '이 운송에 예약됨 · 차량 반납 상태는 아래에서 확인'}</p>
        </section>
      )}

      {data.vehicleProvisionType !== 'DRIVER_PROVIDED' && <VehicleLoanPanel shipmentId={data.shipmentId} mode="company" refreshKey={data.status} />}
      {wide ? (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_360px] items-start gap-5">
          {/* 왼쪽: 지금 · 시각 · 경로 · 화물 */}
          <div className="flex min-w-0 flex-col gap-4">{nowCard}{timesCard}{pair}</div>
          {/* 오른쪽: 다음 할 일 → 기사 → 운송비 → 글자 버튼 줄 */}
          <div className="flex min-w-0 flex-col gap-4">{nextCard}{whoCard}{fareCard}{footer}</div>
        </div>
      ) : (
        // 한 열(본문 900 미만): 지금 → 다음 할 일 → 기사 / 지원자 → 운송비 → 시각 → 경로 · 화물 → 글자 버튼 줄 (DOM 순서 = 보이는 순서)
        <div className="mt-4 flex min-w-0 flex-col gap-4">{nowCard}{nextCard}{whoCard}{fareCard}{timesCard}{pair}{footer}</div>
      )}

      <OfficeToast toast={toast} onClose={(hadFocus) => { setToast(null); if (hadFocus) nowHeadRef.current?.focus() }} announce={false} />
    </div>
  )
}

/* ───────────── P6-3 기사 평가 (완료 확인 뒤) — 오른쪽 열 맨 위 "다음 할 일" 판 ───────────── */
function RatingBox({ id }) {
  const load = useCallback(() => getRequestRating(id), [id])
  const submit = useCallback((body) => rateDriver(id, body), [id])
  return <RatingPanel load={load} submit={submit} tone="office" className={ENTER} />
}
