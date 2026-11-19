import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { applyRequest, getOpenRequest, withdrawApplication } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, Loading, ShipmentBadge, SoonTag, buttonClass } from '../../components/common/ui'
import { areaShort, dateTime, driveTime, num, perKm, pickupSoon, cargoTypeLabel, driveMinutes, toMs, won } from '../../utils/format'
import { RequestRouteCard, RequestCargoCard, RequestConditionsCard } from '../../components/company/RequestPlanPanels'
import { useConfirm } from '../../components/common/useConfirm'
import AssignmentDecision from '../../components/driver/AssignmentDecision'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'

/*
 * 기사: 요청 상세 + 지원 (P3-3). eligibility 로 지원 가능 여부(canApply)를 미리 보여줍니다.
 * 지원 = 바로 배차가 아님. 화주가 지원자를 검토한 뒤 선정 (선정된 뒤 배차 수락은 P3-5)
 * 위에서 아래로: 요금(+km당) → 경로(길찾기) → 핵심 숫자 → 화물 → 지원 판단
 * 휴대폰에서는 운송비와 지원 버튼이 화면 아래(탭바 위)에 고정되어 스크롤하지 않아도 누를 수 있다.
 * 데이터: getOpenRequest(id) / applyRequest(id) / withdrawApplication(myApplication.shipmentApplicationId)
 * - 내 지원서(myApplication): PENDING = "지원했어요 · 화주가 검토 중이에요" + [지원 철회], SELECTED = "선정됐어요"
 * - 지원 · 철회 뒤에는 상세를 다시 받음. 지원 뒤엔 지원 상태 줄로, 철회 뒤엔 지원 버튼(누를 수 있을 때만, 아니면 판 제목)으로 포커스
 * - 지원 · 철회 실패: 오류 안내(오른쪽 판)로 스크롤 + 포커스 (휴대폰에선 판이 맨 아래라 안 보이므로)
 * - 지원 못 할 때 (design.md 8.2 #4): 버튼 글자는 그대로 "이 요청에 지원하기" + 비활성(slate-200 · slate-600),
 *   이유는 버튼 밖 한 줄. 화면 읽기 프로그램은 aria-describedby 로 이유 + 조건 목록까지 읽음
 * - 처음 불러오기 실패: 오류 + 다시 불러오기 (+ 위 "요청 찾기" 링크는 늘 보임)
 * - 404 (M5: 마감 · 남의 배차 · 없는 번호를 서버가 구분하지 않음): "이미 마감되었거나 볼 수 없는 요청" + 요청 찾기 링크 (다시 불러오기 없음)
 *   지원하다가 404 가 와도 같은 안내로
 * - P3-5 선정된 지원서의 배차(myApplication.assignmentStatus):
 *   PENDING = "선정됐어요 · 배차를 수락해 주세요" + [배차 수락] [거절] (PC 판 · 휴대폰 아래 바). 수락 → 진행 중으로 이동, 거절 → 상세 다시 받음
 *   ACCEPTED 이후 = "배차가 확정됐어요" + 진행 중에서 보기 (하차 · 완료 뒤면 운송 내역)
 *   지원서 없이 회사가 직접 배차한 운송(blockedReason "내가 배차받은 운송입니다.") = "내가 배차받은 운송이에요" + 진행 중에서 확인하기
 * - 지원 가능 여부(canApply)는 늘 서버 값. 지원 · 철회 · 지원 실패 뒤 다시 받기가 실패했을 때만 canApply: false 로 둠
 */
const MY_ASSIGNMENT = '내가 배차받은 운송입니다.' // 서버 AcceptServiceImpl 과 같은 문장
const CONFIRMED = ['ACCEPTED', 'DEPARTED', 'PICKED_UP']
const FINISHED = ['DELIVERED', 'COMPLETED']
export default function OpenRequestDetailPage() {
  const { id } = useParams()
  const { me } = useLayoutMe() // 인증 항목이 "미완료"일 때 기사 인증 전인지 · 본인인증만 풀렸는지 구분용
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  // 불러온 결과를 id 와 같이 둠 → 주소의 id 가 바뀌면 이전 요청을 새 id 아래에 보여 주지 않음
  // gone = 서버 404 (마감 · 볼 수 없음)
  const [loaded, setLoaded] = useState({ id: null, data: null, error: '', gone: false })
  const [actionError, setActionError] = useState('') // 지원 · 철회 실패
  const [notice, setNotice] = useState('') // 지원 · 철회 성공을 화면 낭독기에 한 번
  const [busy, setBusy] = useState(false) // 지원 중
  const [withdrawing, setWithdrawing] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const errRef = useRef(null)
  const titleRef = useRef(null)
  const headRef = useRef(null) // 판 제목 (철회 뒤 지원 버튼을 누를 수 없을 때 포커스)
  const statusRef = useRef(null) // 내 지원 상태 줄 (지원 뒤 포커스)
  const applyPcRef = useRef(null)
  const applyMobileRef = useRef(null)
  const pendingFocus = useRef(null) // 'status' | 'afterWithdraw' — 상세를 다시 그린 뒤 옮길 곳
  const data = loaded.id === id ? loaded.data : null
  const loadError = loaded.id === id ? loaded.error : ''
  const gone = loaded.id === id && loaded.gone

  // 처음·주소 바뀔 때 불러오기 (늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getOpenRequest(id)
      .then((res) => alive && setLoaded({ id, data: res.data, error: '' }))
      .catch((err) => alive && setLoaded(failed(id, err)))
    return () => { alive = false }
  }, [id])

  // 지원 · 철회 뒤 새 상세가 그려지면 포커스를 옮김 (누른 버튼이 사라지므로)
  useEffect(() => {
    const f = pendingFocus.current
    if (!f || !data) return
    pendingFocus.current = null
    requestAnimationFrame(() => {
      if (f === 'status') { statusRef.current?.focus(); return }
      // 철회 뒤: 지금 보이는 지원 버튼(PC 판 · 휴대폰 아래 바)이 눌리면 거기로, 아니면 판 제목으로 (이유 줄이 바로 아래)
      const btn = [applyPcRef.current, applyMobileRef.current].find((el) => el && el.getClientRects().length > 0)
      if (btn && !btn.disabled) btn.focus()
      else headRef.current?.focus()
    })
  }, [data])

  // 다시 불러오기: 오류를 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
  // 성공하면 누른 버튼이 사라지므로 포커스를 제목(h1)으로
  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    setLoaded({ id, data: null, error: '' })
    try {
      const res = await getOpenRequest(id)
      setLoaded({ id, data: res.data, error: '' })
      requestAnimationFrame(() => titleRef.current?.focus())
    } catch (err) {
      setLoaded(failed(id, err))
    } finally {
      setRetrying(false)
    }
  }

  // 지원 · 철회 뒤 최신 상세. 'ok' | 'gone'(404 → 마감 안내로 바뀜) | 'fail'(그대로 둠, 앞의 결과 · 오류가 더 중요)
  const refresh = async () => {
    try {
      const res = await getOpenRequest(id)
      setLoaded({ id, data: res.data, error: '' })
      return 'ok'
    } catch (err) {
      if (isGone(err)) { setLoaded(failed(id, err)); return 'gone' }
      return 'fail'
    }
  }
  // 다시 받기가 실패했을 때만: 받은 결과로 화면을 고쳐 둠 (버튼이 이전 상태로 남지 않게)
  // 지원 가능 여부는 화면에서 다시 계산하지 않음 (서버 EligibilityService 몫) → 모르면 canApply: false
  // changes.myApplication 이 있으면 그 값으로 (null = 지원서 없어짐 → 이전 "이미 지원한 요청" 사유도 지움)
  const patch = (changes = {}) => setLoaded((l) => {
    if (l.id !== id || !l.data) return l
    const el = l.data.eligibility
    const clearReason = 'myApplication' in changes && !changes.myApplication
    return {
      ...l,
      data: { ...l.data, ...changes, eligibility: el && { ...el, canApply: false, ...(clearReason ? { blockedReason: null } : {}) } },
    }
  })
  const showError = (msg) => {
    setActionError(msg)
    // 오류 안내로 스크롤 (움직임 줄이기면 바로) + 포커스. 휴대폰에선 안내가 화면 맨 아래에 있음
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      errRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
      errRef.current?.focus({ preventScroll: true })
    })
  }
  // 확인 판이 닫히며 포커스가 body 로 빠지지 않게. 판이 아직 열려(모달) 있어서 다음 프레임에
  const restore = (trigger) => requestAnimationFrame(() => { if (!errRef.current?.contains(document.activeElement)) trigger.focus({ preventScroll: true }) })

  const onApply = async (ev) => {
    const trigger = ev.currentTarget // 버튼이 둘(휴대폰 아래 바 · PC 판)이라 누른 쪽으로 포커스를 돌려줌
    const ok = await confirm({
      title: '이 요청에 지원할까요?',
      desc: '화주가 지원자를 검토한 뒤 선정 여부가 정해져요. 검토 중에는 철회할 수 있어요.',
      rows: [['운송비', won(data.estimatedFare)], ['출발', data.pickupAddress], ['도착', data.deliveryAddress], ['상차', dateTime(data.pickupAt)]],
      okLabel: '지원하기',
    })
    restore(trigger)
    if (!ok) return
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      const res = await applyRequest(id)
      const a = res.data
      pendingFocus.current = 'status'
      if ((await refresh()) === 'fail') patch({ myApplication: { shipmentApplicationId: a?.shipmentApplicationId, status: a?.status ?? 'PENDING', statusLabel: a?.statusLabel } })
      setNotice('지원했어요. 화주가 검토 중이에요.')
    } catch (err) {
      if (isGone(err)) { setLoaded(failed(id, err)); return } // 그사이 마감 → 마감 안내로
      // 409 이미 지원 · 400 지원 조건 · 지원 횟수 제한. 최신 상태 다시 보기 (실패해도 지원 오류는 그대로 둠)
      const r = await refresh()
      if (r === 'gone') return
      if (r === 'fail' && err?.response) patch() // 서버가 거절했는데 새 값을 못 받음 → 버튼만 막아 둠
      showError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onWithdraw = async (ev) => {
    const trigger = ev.currentTarget
    const app = data.myApplication
    const ok = await confirm({
      title: '지원을 철회할까요?',
      desc: '화주의 지원자 목록에서 빠져요. 같은 요청에는 철회한 것까지 합쳐 10번까지 지원할 수 있어요.',
      rows: [['운송비', won(data.estimatedFare)], ['출발', data.pickupAddress], ['도착', data.deliveryAddress]],
      okLabel: '철회하기',
      danger: true,
    })
    restore(trigger)
    if (!ok) return
    setWithdrawing(true)
    setActionError('')
    setNotice('')
    try {
      await withdrawApplication(app.shipmentApplicationId)
      pendingFocus.current = 'afterWithdraw'
      if ((await refresh()) === 'fail') patch({ myApplication: null })
      setNotice('지원을 철회했어요.')
    } catch (err) {
      // 409: 검토 중인 지원서만 철회 가능 (그사이 선정 · 거절됨) → 최신 상태로
      if ((await refresh()) === 'gone') return
      showError(errorMessage(err))
    } finally {
      setWithdrawing(false)
    }
  }

  // 배차 수락 → 진행 중으로 / 거절 → 상세 다시 받기 (지원서는 CANCELLED, 요청은 다시 공개) / 그사이 바뀜 → 다시 받고 문구
  const onDecision = async (result, msg) => {
    setActionError('')
    setNotice('')
    if (result === 'accepted') { navigate('/driver/ongoing'); return }
    if (result === 'rejected') {
      pendingFocus.current = 'afterWithdraw' // 지원 버튼(누를 수 있으면) 또는 판 제목으로
      const r = await refresh()
      if (r === 'gone') return
      if (r === 'fail') patch({ myApplication: null })
      setNotice('배차를 거절했어요.')
      return
    }
    if ((await refresh()) === 'gone') return
    showError(msg || '배차 상태가 바뀌었어요. 다시 확인해 주세요.')
  }

  const back = (
    <Link to="/driver/open" className={`mb-4 inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      요청 찾기
    </Link>
  )

  if (!data && gone) {
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Empty title="이미 마감되었거나 볼 수 없는 요청이에요" desc="다른 공고를 찾아보세요."
          action={<Link to="/driver/open" className={buttonClass('outline')}>요청 찾기</Link>} />
      </div>
    )
  }

  if (!data) {
    if (!loadError && !retrying) return <>{back}<Loading /></>
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Alert live>{loadError}</Alert>
        <div className="mt-3">
          <Button variant="outline" busy={retrying} onClick={retry}>다시 불러오기</Button>
        </div>
      </div>
    )
  }

  const elig = data.eligibility // 응답에 지원 조건이 빠지면 null → "확인하지 못했어요" 한 줄
  const e = elig ?? {}
  const open = data.status === 'REQUESTED'
  // 내 진행 중 지원서 (PENDING · SELECTED 만 옴). 있으면 지원 버튼 대신 지원 상태
  const mine = data.myApplication && ['PENDING', 'SELECTED'].includes(data.myApplication.status) ? data.myApplication : null
  // 누를 수 없을 때 버튼 밖 한 줄로 이유 (오른쪽 판 체크와 같은 순서 · 같은 말)
  // 순서는 서버 검사(EligibilityService.evaluate)와 같음: 상차 지남 → 인증 → 운행 → 면허 → 진행 중 3건 → 시간 겹침 → 차량
  // 새 칸(licenseValid · scheduleConflict · pickupPassed)은 예전 서버엔 없을 수 있어서 === 로만 봄
  const tooMany = !e.canApply && (e.blockedReason ?? '').startsWith('진행 중인 운송이')
  // 서버 verified = 기사 승인 + 본인인증 유지. 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀린 경우
  const reverifyOnly = !e.verified && needsReverify(me)
  // 지원서 없이 나에게 온 배차 (회사 직접 배차 등, 알림에서 열었을 때)
  const mineAssigned = !mine && !open && e.blockedReason === MY_ASSIGNMENT
  const blocked = !open ? (mineAssigned ? '내가 배차받은 운송이에요' : '이미 배차된 요청이에요')
    : !elig ? '지원 조건을 확인하지 못했어요'
    : e.pickupPassed === true ? '상차 시각이 지났어요'
    : !e.verified ? (reverifyOnly ? '본인인증을 다시 해야 해요' : '기사 인증이 필요해요')
    : !e.drivable ? '운행이 꺼져 있어요'
    : e.licenseValid === false ? '면허 갱신이 필요해요'
    : tooMany ? '진행 중인 운송이 꽉 찼어요'
    : e.scheduleConflict === true ? '다른 운송과 시간이 겹쳐요'
    : !e.hasSuitableVehicle ? '맞는 차량이 없어요'
    : !e.canApply ? (e.blockedReason || '지금은 지원할 수 없어요')
    : ''
  // 일정 줄: 서버 첫 실패 사유가 일정 문제면 그 문장(날짜 · 시각 포함)을 그대로
  const scheduleBad = tooMany || e.scheduleConflict === true
  const scheduleText = !scheduleBad ? '겹치는 운송이 없어요'
    : tooMany || (e.blockedReason ?? '').includes('시간이 겹칩니다') ? e.blockedReason
    : '다른 운송과 3시간 안으로 시간이 겹쳐요'
  const label = busy ? '지원 중…' : '이 요청에 지원하기'
  const unit = perKm(data.estimatedFare, data.distanceKm) // 목록과 같은 기준 (5km 미만은 숨김)
  const area = (addr) => (addr ?? '-').split(' ').slice(0, 2).join(' ') // RouteLines 와 같은 시 · 구
  const descId = 'apply-checks'
  const canGo = !mine && !blocked && open
  const heading = mine ? '내 지원' : canGo ? '지원할 수 있어요' : '지원 전에 확인해 주세요'
  // 선정된 지원서의 배차 상태 (P3-5)
  const asg = mine?.status === 'SELECTED' ? mine.assignmentStatus : null
  const awaiting = asg === 'PENDING' && mine.shipmentAssignmentId != null
  const confirmedTo = CONFIRMED.includes(asg) ? ['/driver/ongoing', '진행 중에서 보기'] : FINISHED.includes(asg) ? ['/driver/history', '운송 내역에서 보기'] : null
  const statusText = awaiting ? '선정됐어요 · 배차를 수락해 주세요'
    : confirmedTo ? '배차가 확정됐어요'
    : mine?.status === 'SELECTED' ? '선정됐어요'
    : '지원했어요 · 화주가 검토 중이에요'
  const routeShort = `${areaShort(data.pickupSido, data.pickupSigungu)} → ${areaShort(data.deliverySido, data.deliverySigungu)}`
  const decision = (layout) => (
    <AssignmentDecision
      assignmentId={mine.shipmentAssignmentId}
      summary={{ route: routeShort, pickupAt: data.pickupAt, fare: data.estimatedFare }}
      deadline={mine.acceptDeadline}
      layout={layout}
      onDone={onDecision}
    />
  )
  const textLink = `inline-flex min-h-11 items-center rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`

  return (
    <div className="pb-28 lg:pb-0">
      {confirmDialog}
      <p className="sr-only" role="status">{notice}</p>
      <h1 ref={titleRef} tabIndex={-1} className="sr-only outline-none">{area(data.pickupAddress)} → {area(data.deliveryAddress)} 요청</h1>
      {back}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="space-y-4">
          {/* 공개 상세: 저장된 경로·이 차량 배정분을 화주 화면과 같은 형식으로 보여줍니다. */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600">{data.companyName ?? '화주'} · 요청 #{data.shipmentId}</p>
              <div className="flex items-center gap-2"><ShipmentBadge status={data.status} />
                {data.stops?.length > 0 && <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700"><svg aria-hidden="true" viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="4" cy="15" r="2" /><circle cx="10" cy="5" r="2" /><circle cx="16" cy="12" r="2" /><path d="m5 13 4-6m2.5 0 3 3" /></svg>경유 {data.stops.length}곳</span>}
                {pickupSoon(data.status, data.pickupAt) && <SoonTag at={data.pickupAt} />}
              </div>
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">{data.title || `${cargoTypeLabel(data.cargoType)} 운송 기사 모집`}</h2>
            <dl className="mt-5 grid gap-3 sm:grid-cols-3">
              <Fact label="상차 예정" value={dateTime(data.pickupAt)} />
              <Fact label="도착 예상 (약)" value={estimatedArrival(data.pickupAt, data.distanceKm)} />
              <Fact label="하차 기한" value={dateTime(data.deliveryDueAt)} />
            </dl>
          </section>
          <RequestRouteCard data={data} when={dateTime} driveTime={driveTime} publicView />
          <RequestCargoCard data={data} />
          <RequestConditionsCard data={data} />
        </div>

        {/* 지원 판단: 내가 지원할 수 있는지 + 버튼 (이미 지원했으면 내 지원 상태 + 철회) */}
        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold">운송비</h2>
            <p className="mt-4 text-3xl font-bold tabular-nums">{won(data.estimatedFare)}</p>
            <p className="mt-2 text-sm text-slate-600">차량 1대 기준{unit ? ` · km당 ${num(unit)}원` : ''}</p>
          </section>
          <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold">모집 현황</h2>
            <p className="mt-4 text-2xl font-bold">{data.confirmedVehicleCount ?? 0} / {data.groupTotal ?? 1}대 확정</p>
            <progress aria-label="배차 확정 비율" className="mt-4 h-2 w-full accent-violet-600" max={Math.max(1, data.groupTotal ?? 1)} value={data.confirmedVehicleCount ?? 0} />
            <p className="mt-2 text-sm text-slate-600">지원 가능한 차량 {data.groupRemaining ?? 0}대</p>
          </section>
          <section className={`rounded-lg border p-5 sm:p-6 ${canGo ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
            <h2 ref={headRef} tabIndex={-1} className="rounded text-[17px] font-bold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">{heading}</h2>
            {mine && (
              <p ref={statusRef} tabIndex={-1} className="mt-3 flex items-start gap-2 rounded text-[16px] font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-white" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>
                </span>
                {statusText}
              </p>
            )}
            {confirmedTo && <Link to={confirmedTo[0]} className={`mt-1 ${textLink}`}>{confirmedTo[1]}</Link>}
            {!elig ? (
              <p id={descId} className="mt-3 text-[15px] text-slate-700">지원 조건을 확인하지 못했어요</p>
            ) : (
              <>
                <ul id={descId} className={`${mine ? 'mt-4 border-t border-slate-100 pt-4' : 'mt-3'} space-y-2.5 text-[15px]`}>
                  {e.pickupPassed === true && <Check ok={false} text="상차 시각이 지난 요청이에요" />}
                  <Check ok={e.verified} text={e.verified ? '기사 인증을 마쳤어요' : reverifyOnly ? '이름이나 연락처가 바뀌어 본인인증을 다시 해야 해요' : '기사 인증이 필요해요'} />
                  <Check ok={e.drivable} text={e.drivable ? '운행 가능 상태예요' : '운행이 꺼져 있어요. 요청 찾기 맨 위에서 켤 수 있어요'} />
                  {e.licenseValid !== undefined && (
                    <Check ok={e.licenseValid} text={e.licenseValid ? '면허 유효기간이 남아 있어요' : '면허 유효기간이 지났어요. 기사 인증에서 면허를 갱신해 주세요'} />
                  )}
                  {e.scheduleConflict !== undefined && <Check ok={!scheduleBad} text={scheduleText} />}
                  <Check ok={e.hasSuitableVehicle} text={!e.hasSuitableVehicle ? '조건에 맞는 승인된 운행 가능 차량이 없어요' : e.suitablePlateNumber ? `조건에 맞는 차량 ${e.suitablePlateNumber}` : '조건에 맞는 차량이 있어요'} />
                </ul>
                {!mine && (!e.verified || e.licenseValid === false ? (
                  <Link to="/driver/verify" className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{!e.verified ? (reverifyOnly ? '본인인증 다시 하러 가기' : '기사 인증하러 가기') : '면허 갱신하러 가기'}</Link>
                ) : (!e.hasSuitableVehicle || !e.drivable) && (
                  <Link to={!e.hasSuitableVehicle ? '/driver/vehicles/new' : '/driver/open'} className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>
                    {!e.hasSuitableVehicle ? '맞는 차량 등록하러 가기' : '운행 상태 켜러 가기'}
                  </Link>
                ))}
              </>
            )}
            {/* 지원 · 철회 실패 안내: 늘 그려 두는 live 칸. 실패하면 여기로 스크롤 + 포커스 */}
            <div ref={errRef} tabIndex={-1} className="scroll-mt-20 rounded-lg outline-none">
              <Alert live className="mt-4">{actionError}</Alert>
            </div>

            {/* PC: 카드 안 버튼 (지원 · 철회) + 누를 수 없을 때 이유 한 줄 */}
            <div className="hidden lg:block">
              {mine ? (
                mine.status === 'PENDING' ? (
                  <Button variant="outline" size="lg" className="mt-4 h-12 w-full" onClick={onWithdraw} busy={withdrawing}>{withdrawing ? '철회 중…' : '지원 철회'}</Button>
                ) : awaiting && decision('full')
              ) : (
                <>
                  <Button ref={applyPcRef} size="lg" className="mt-4 h-14 w-full text-[17px]" onClick={onApply} busy={busy} disabled={!!blocked} aria-describedby={blocked ? `apply-reason ${descId}` : descId}>{label}</Button>
                  {blocked && <p id="apply-reason" className="mt-2 text-[14px] text-slate-600">{blocked}</p>}
                  {mineAssigned && <Link to="/driver/ongoing" className={textLink}>진행 중에서 확인하기</Link>}
                </>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* 휴대폰: 탭바 위에 고정된 운송비 + 지원(또는 철회) 버튼. 누를 수 없으면 이유 한 줄을 위에 */}
      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
        {!mine && blocked && (
          <div className="mx-auto mb-1 flex max-w-5xl items-center justify-between gap-3">
            <p id="apply-reason-m" className="min-w-0 truncate text-[13px] text-slate-600">{blocked}</p>
            {mineAssigned && <Link to="/driver/ongoing" className={`shrink-0 ${textLink} text-[14px]`}>진행 중에서 확인하기</Link>}
          </div>
        )}
        {mine && <p className="mx-auto mb-2 max-w-5xl truncate text-[13px] font-semibold text-slate-800">{statusText}</p>}
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <div className="shrink-0">
            <p className="text-[12px] text-slate-600">운송비</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
          </div>
          {mine ? (
            mine.status === 'PENDING' ? <Button variant="outline" size="lg" className="h-13 flex-1 text-[16px]" onClick={onWithdraw} busy={withdrawing}>{withdrawing ? '철회 중…' : '지원 철회'}</Button>
              : awaiting ? decision('bar')
              : confirmedTo && <Link to={confirmedTo[0]} className={`${buttonClass('outline', 'lg')} h-13 flex-1 text-[16px]`}>{confirmedTo[1]}</Link>
          ) : (
            <Button ref={applyMobileRef} size="lg" className="h-13 flex-1 text-[16px]" onClick={onApply} busy={busy} disabled={!!blocked} aria-describedby={blocked ? `apply-reason-m ${descId}` : descId}>{label}</Button>
          )}
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-3">
      <dt className="text-[12px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-slate-900">
        {value}
        {sub && <span className="mt-0.5 block text-[12px] font-medium text-slate-600">{sub} 운행</span>}
      </dd>
    </div>
  )
}

function Check({ ok, text }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${ok ? 'bg-emerald-600' : 'bg-rose-600'}`} aria-hidden="true">
        {ok ? (
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><path d="M12 7v6M12 17h.01" /></svg>
        )}
      </span>
      <span className={ok ? 'text-slate-900' : 'font-semibold text-rose-700'}>
        <span className="sr-only">{ok ? '충족: ' : '미충족: '}</span>
        {text}
      </span>
    </li>
  )
}

const isGone = (err) => err?.response?.status === 404
/** 불러오기 실패 → 404 면 마감 안내, 그 밖은 오류 + 다시 불러오기 */
const failed = (id, err) => ({ id, data: null, error: isGone(err) ? '' : errorMessage(err), gone: isGone(err) })

/** 도착 예상은 거리 기반 미리보기이며 저장된 하차 기한과 구분합니다. */
function estimatedArrival(at, km) {
  const start = toMs(at)
  const minutes = driveMinutes(km)
  if (start == null || minutes == null) return '—'
  // toMs 는 한국 시간 기준 → toISOString(UTC) 대신 로컬 값으로 문자열을 만들어 dateTime 에 넘김
  const d = new Date(start + minutes * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return dateTime(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`)
}
