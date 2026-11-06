import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { cancelRequest, estimateFee, getRequest } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, CargoTag, DispatchBadge, FOCUS, Loading, MapLink, Plate, Sheet, ShipmentBadge, VehicleTag } from '../../components/common/ui'
import { dateTime, dayLabel, driveMinutes, driveTime, elapsedText, num, perKm, shortAddr, toMs, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

/*
 * 요청 상세 (화주) — 화주가 궁금한 순서대로
 *   ① 지금 어떤 상황인가 (한 줄 + 상차 · 도착 예상 · 기한)  ② 단계별로 언제 무엇이 됐나 (타임라인)
 *   ③ 누가 오나 · 연락은?  ④ 운송비가 어떻게 나왔나 (항목 그대로)  ⑤ 취소할 수 있나
 * 도착 예상은 서버 값이 아니라 상차(또는 실제 상차) 시각 + 거리로 계산한 대략값 → 항상 "약"
 */
const ACTIVE = ['REQUESTED', 'ASSIGNED', 'IN_TRANSIT']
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

export default function RequestDetailPage() {
  const [confirm, confirmDialog] = useConfirm()
  const { id } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null) // 마지막으로 불러온 시각
  const [now, setNow] = useState(() => Date.now()) // "n분째" 표시용 시계
  const [feeParts, setFeeParts] = useState(null) // 요금 구성 (기존 요금 미리보기 API로 다시 계산)
  const navigate = useNavigate()

  const load = async () => {
    try {
      const res = await getRequest(id)
      setData(res.data)
      setUpdatedAt(Date.now())
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  // 처음 · 주소 바뀔 때 불러오기 (빠르게 다른 요청으로 넘어가면 늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getRequest(id)
      .then((res) => {
        if (!alive) return
        setData(res.data)
        setUpdatedAt(Date.now())
      })
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [id])

  // 진행 중이면 30초마다 조용히 다시 불러오기 (탭이 안 보일 땐 쉼) + 10초마다 시계 갱신
  const status = data?.status
  useEffect(() => {
    if (!ACTIVE.includes(status)) return
    const poll = setInterval(() => {
      if (document.hidden) return
      getRequest(id)
        .then((res) => { setData(res.data); setUpdatedAt(Date.now()) })
        .catch(() => {}) // 잠깐 끊겨도 화면은 그대로 두고 다음 번에 다시
    }, 30000)
    const tick = setInterval(() => setNow(Date.now()), 10000)
    return () => { clearInterval(poll); clearInterval(tick) }
  }, [id, status])

  // 요금 구성: 등록 때와 같은 조건으로 요금 미리보기 API를 한 번 불러 항목별로 보여 줌
  const feeKey = data ? JSON.stringify([data.distanceKm, data.requiredTonnage, data.requiredVehicleType, data.cargoType]) : null
  useEffect(() => {
    if (!feeKey) return
    let alive = true
    const [distanceKm, requiredTonnage, requiredVehicleType, cargoType] = JSON.parse(feeKey)
    estimateFee({ distanceKm, requiredTonnage, requiredVehicleType, cargoType })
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
      rows: [['경로', `${shortAddr(data.pickupAddress)} → ${shortAddr(data.deliveryAddress)}`], ['상차', when(data.pickupAt)], ['운송비', won(data.estimatedFee)]],
      okLabel: '요청 취소',
      cancelLabel: '돌아가기',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try { await cancelRequest(id); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Loading />

  const d = data.dispatch
  const canceled = data.status === 'CANCELED'
  const done = data.status === 'COMPLETED'
  // 도착 예상(약): 실제 상차했으면 그 시각부터, 아니면 상차 예정 시각부터 거리로 계산
  const drive = driveMinutes(data.distanceKm)
  const startMs = toMs(d?.pickedUpAt) ?? toMs(data.pickupAt)
  const arriveMs = startMs != null && drive != null ? startMs + drive * 60000 : null
  const dueMs = toMs(data.deliveryDueAt)
  const overDue = !done && !canceled && arriveMs != null && dueMs != null && arriveMs > dueMs

  return (
    <>
      {confirmDialog}
      <AppTitle
        back={
          <Link to="/company/requests" className={`mb-3 inline-flex items-center gap-1 rounded text-[14px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            요청 목록
          </Link>
        }
        title={<span className="flex flex-wrap items-center gap-3">{shortAddr(data.pickupAddress)} → {shortAddr(data.deliveryAddress)} <ShipmentBadge status={data.status} /></span>}
        desc={`요청번호 ${data.shipmentId} · ${dateTime(data.requestedAt)} 등록`}
        right={
          <Button variant="outline" onClick={onCopy}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 8h11v11H8zM5 16V5h11" /></svg>
            같은 조건으로 다시 요청
          </Button>
        }
      />
      <Alert>{error}</Alert>

      {/* ① 지금 상황 + ② 타임라인 */}
      <Sheet className="mb-4">
        <NowBar data={data} now={now} arriveMs={arriveMs} dueMs={dueMs} overDue={overDue} updatedAt={updatedAt} onReload={load} />
        {!canceled && <Timeline data={data} arriveMs={arriveMs} />}
      </Sheet>

      {/* 세 칸: [경로 · 화물] [운송비] [기사 · 취소] — 1920 PC에서 높이가 고르게 */}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-4">
          <Sheet title="경로" bodyClassName="px-5 py-4">
            <ol className="space-y-4">
              <Stop mark="상" tone="bg-blue-600" label="상차" sub={`상차 · ${when(data.pickupAt)}`} addr={data.pickupAddress} />
              <Stop mark="하" tone="bg-rose-600" label="하차" sub={`하차 · 기한 ${when(data.deliveryDueAt)}`} addr={data.deliveryAddress} />
            </ol>
            <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-[15px]">
              <Row label="거리">{num(data.distanceKm, 'km')}</Row>
              <Row label="운행 시간">{driveTime(data.distanceKm) ?? '-'}</Row>
              <Row label="받는 분">
                {data.receiverName ? (
                  <>
                    {data.receiverName}
                    {data.receiverPhone && <a href={`tel:${data.receiverPhone}`} className={`ml-2 rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{data.receiverPhone}</a>}
                  </>
                ) : '-'}
              </Row>
            </dl>
          </Sheet>

          <Sheet title="화물 · 차량" bodyClassName="px-5 py-2">
            <dl className="divide-y divide-slate-100 text-[15px]">
              <Row label="화물 종류"><CargoTag type={data.cargoType} size="sm" /></Row>
              <Row label="무게">{num(data.cargoWeight, 'kg')}</Row>
              <Row label="필요 차량"><VehicleTag type={data.requiredVehicleType} label={vehicleLabel(data.requiredVehicleType)} ton={num(data.requiredTonnage, '톤')} /></Row>
              <Row label="요청 사항">{data.memo || '-'}</Row>
            </dl>
          </Sheet>
        </div>
        <FeeCard data={data} parts={feeParts} />
        <div className="space-y-4">
          <DriverCard data={data} now={now} />
          <CancelCard data={data} busy={busy} onCancel={onCancel} />
        </div>
      </div>
    </>
  )
}

/* ───────────── ① 지금 상황 ───────────── */
function NowBar({ data, now, arriveMs, dueMs, overDue, updatedAt, onReload }) {
  const d = data.dispatch
  const name = d?.driverName ? `${d.driverName} 기사님` : '기사님'
  const waited = toMs(data.requestedAt) != null ? Math.max(0, now - toMs(data.requestedAt)) : null
  const pickMs = toMs(data.pickupAt)

  let head
  let sub
  let tone = 'bg-indigo-50 text-indigo-700'
  if (data.status === 'CANCELED') {
    head = '취소된 요청이에요'
    sub = '같은 조건으로 다시 요청하면 경로 · 화물 · 차량이 채워진 채로 시작해요.'
    tone = 'bg-slate-100 text-slate-500'
  } else if (data.status === 'COMPLETED') {
    const at = toMs(d?.completedAt)
    head = `하차 완료 · ${when(d?.completedAt)}`
    sub = at != null && dueMs != null ? (at <= dueMs ? `하차 기한보다 ${elapsedText(dueMs - at)} 먼저 도착했어요.` : `하차 기한보다 ${elapsedText(at - dueMs)} 늦게 도착했어요.`) : '운송이 끝났어요.'
    tone = 'bg-emerald-50 text-emerald-700'
  } else if (data.status === 'REQUESTED') {
    head = `기사님 찾는 중${waited != null ? ` · ${elapsedText(waited)}째` : ''}`
    sub = '조건이 맞는 기사님이 수락하면 이 화면에 이름 · 차량번호 · 연락처가 바로 떠요.'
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
      <div className="grid items-center gap-5 px-6 py-5 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 items-center gap-4">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg ${tone}`} aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-[20px] font-bold leading-tight text-slate-900" role="status">{head}</p>
            <p className="mt-1 text-[15px] text-slate-600">{sub}</p>
          </div>
        </div>

        {/* 시각 세 칸: 폭 고정 → 요청마다 같은 자리 */}
        <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200">
          <TimeCell label="상차 예정" value={when(data.pickupAt)} />
          <TimeCell label="도착 예상 (약)" value={arriveMs != null && data.status !== 'CANCELED' ? whenMs(arriveMs) : '-'} warn={overDue} />
          <TimeCell label="하차 기한" value={when(data.deliveryDueAt)} />
        </dl>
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
    <div className="w-[176px] px-4 py-3">
      <dt className="text-[13px] font-semibold text-slate-500">{label}</dt>
      <dd className={`mt-0.5 whitespace-nowrap text-[17px] font-bold tabular-nums ${warn ? 'text-rose-700' : 'text-slate-900'}`}>{value}</dd>
    </div>
  )
}

/* ───────────── ② 타임라인 ───────────── */
// 다음 단계 아래에 쓰는 지금 하는 일
const NEXT_WORD = ['', '기사님 찾는 중', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']

function Timeline({ data, arriveMs }) {
  const d = data.dispatch
  const steps = [
    { label: '요청 등록', at: data.requestedAt },
    { label: '기사 수락', at: d?.acceptedAt },
    { label: '출발', at: d?.departedAt },
    { label: '상차', at: d?.pickedUpAt, plan: `예정 ${when(data.pickupAt)}` },
    { label: '하차 완료', at: d?.completedAt, plan: arriveMs != null ? `약 ${whenMs(arriveMs)}` : null },
  ]
  const finished = data.status === 'COMPLETED'
  const curIdx = steps.reduce((a, s, i) => (s.at ? i : a), 0)

  return (
    <ol className="grid grid-cols-5 px-4 pb-6 pt-8" aria-label="진행 단계">
      {steps.map((s, i) => {
        const done = !!s.at
        const cur = i === curIdx && !finished
        const next = i === curIdx + 1 && !finished
        const prev = steps[i - 1]
        // 앞 단계에서 걸린 시간 (둘 다 끝났을 때만)
        const gap = i > 0 && done && prev.at && toMs(s.at) != null && toMs(prev.at) != null ? elapsedText(Math.max(0, toMs(s.at) - toMs(prev.at))) : null
        return (
          <li key={s.label} className="relative text-center" aria-current={cur ? 'step' : undefined}>
            {i > 0 && (
              <>
                <span className={`absolute right-1/2 top-[9px] h-0.5 w-full overflow-hidden ${done ? 'bg-indigo-600' : next ? 'bg-indigo-100' : 'bg-slate-200'}`} aria-hidden="true">
                  {next && <span className="step-flow absolute inset-0" />}
                </span>
                {gap && <span className="absolute right-1/2 top-[-14px] w-full text-center text-[12px] tabular-nums text-slate-400">{gap === '방금' ? '1분 안' : gap}</span>}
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
              {s.at ? when(s.at) : next ? <>{NEXT_WORD[i]}<span className="step-dots" aria-hidden="true" /></> : (s.plan ?? '대기')}
            </span>
            {/* 지금 진행 중인 다음 단계가 상차 · 하차면 예정 시각을 한 줄 더 (자리는 항상 잡아 둠 → 줄 높이 같게) */}
            <span className="block h-[18px] text-[12px] tabular-nums text-slate-400">{next && s.plan ? s.plan : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ───────────── ③ 기사 ───────────── */
function DriverCard({ data, now }) {
  const d = data.dispatch
  if (!d) {
    const t = toMs(data.requestedAt)
    return (
      <Sheet title="배차 기사" bodyClassName="px-5 py-4">
        {data.status === 'CANCELED' ? (
          <p className="text-[15px] text-slate-600">배차되지 않고 취소됐어요.</p>
        ) : (
          <>
            <p className="inline-flex items-center gap-2 text-[16px] font-semibold text-amber-700">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500 motion-reduce:animate-none" aria-hidden="true" />
              찾는 중{t != null && <span className="font-normal text-slate-500">· {elapsedText(Math.max(0, now - t))}째</span>}
            </p>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              {vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')} 이상 차를 가진 인증 기사님께 보이고 있어요.
            </p>
          </>
        )}
      </Sheet>
    )
  }
  // 배차된 차가 요청 조건에 맞는지 (서버 수락 규칙과 같은 기준: 차종 같음 + 톤수 이상)
  const fits = d.vehicleType && (!data.requiredVehicleType || d.vehicleType === data.requiredVehicleType) && Number(d.tonnage) >= Number(data.requiredTonnage ?? 0)
  const btn = `flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold ${FOCUS}`
  return (
    <Sheet title="배차 기사" right={<DispatchBadge status={d.status} />} bodyClassName="px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-indigo-50 text-[17px] font-bold text-indigo-700" aria-hidden="true">{d.driverName?.slice(0, 1)}</span>
        <div className="min-w-0">
          <p className="text-[18px] font-bold text-slate-900">{d.driverName} 기사님</p>
          <p className="text-[13px] text-slate-500">{when(d.acceptedAt)} 수락</p>
        </div>
      </div>
      {d.plateNumber && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3">
          <Plate number={d.plateNumber} />
          <span className="text-right text-[14px] font-semibold text-slate-700">{vehicleLabel(d.vehicleType)} {num(d.tonnage, '톤')}</span>
        </div>
      )}
      {d.plateNumber && fits && <p className="mt-2 text-[13px] text-slate-500">요청한 차량 조건({vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')} 이상)에 맞는 차예요.</p>}
      {d.driverPhone && (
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
function FeeCard({ data, parts }) {
  const unit = perKm(data.estimatedFee, data.distanceKm)
  const rows = parts && [
    ['기본 요금', parts.baseFee, '모든 운송 공통'],
    ['거리 요금', parts.distanceFee, num(data.distanceKm, 'km')],
    ['톤수 요금', parts.tonnageFee, num(data.requiredTonnage, '톤')],
    ['차종 추가', parts.vehicleFee, vehicleLabel(data.requiredVehicleType)],
    ['화물 추가', parts.cargoFee, data.cargoType],
  ]
  const sum = rows ? rows.reduce((a, r) => a + (Number(r[1]) || 0), 0) : 0
  const round = parts?.total != null ? parts.total - sum : 0
  const same = parts?.total == null || parts.total === data.estimatedFee
  return (
    <Sheet title="운송비" right={unit && <span className="text-[13px] tabular-nums text-slate-500">km당 약 {won(unit)}</span>} bodyClassName="px-5 py-4">
      <p className="text-[30px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFee)}</p>
      <p className="mt-1 text-[13px] text-slate-600">요청할 때 확정된 금액이에요. 나중에 붙는 추가 요금 없어요.</p>
      {rows && (
        <dl className="mt-4 border-t border-slate-100 pt-3 text-[14px]">
          {rows.map(([k, v, why]) => (
            <div key={k} className="grid grid-cols-[76px_minmax(0,1fr)_96px] items-baseline gap-2 py-1">
              <dt className="text-slate-700">{k}</dt>
              <span className="truncate text-[13px] text-slate-400">{v ? why : '해당 없음'}</span>
              <dd className={`text-right tabular-nums ${v ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{won(v)}</dd>
            </div>
          ))}
          {round > 0 && (
            <div className="grid grid-cols-[76px_minmax(0,1fr)_96px] items-baseline gap-2 py-1">
              <dt className="text-slate-700">끝전</dt>
              <span className="text-[13px] text-slate-400">100원 단위 올림</span>
              <dd className="text-right font-semibold tabular-nums text-slate-900">{won(round)}</dd>
            </div>
          )}
          <div className="mt-2 grid grid-cols-[76px_minmax(0,1fr)_96px] items-baseline gap-2 border-t border-slate-200 pt-2">
            <dt className="font-semibold text-slate-900">합계</dt>
            <span />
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
function CancelCard({ data, busy, onCancel }) {
  if (data.status === 'COMPLETED' || data.status === 'CANCELED') return null
  const phone = data.dispatch?.driverPhone
  if (data.status === 'REQUESTED') {
    return (
      <Sheet title="취소" bodyClassName="px-5 py-4">
        <p className="text-[14px] leading-relaxed text-slate-700">기사님이 수락하기 전이라 지금은 바로 취소할 수 있어요. 수락된 뒤에는 이 화면에서 취소할 수 없어요.</p>
        <button type="button" onClick={onCancel} disabled={busy} className={`mt-3 flex h-11 w-full items-center justify-center rounded-lg bg-white text-[15px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 disabled:opacity-60 ${FOCUS}`}>
          {busy ? '취소 중…' : '요청 취소하기'}
        </button>
      </Sheet>
    )
  }
  return (
    <Sheet title="취소 · 변경" bodyClassName="px-5 py-4">
      <p className="text-[14px] leading-relaxed text-slate-700">
        기사님이 이미 수락해서 이 화면에서는 취소할 수 없어요. 일정이나 하차지가 바뀌었으면{' '}
        {phone ? <a href={`tel:${phone}`} className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>기사님께 먼저 전화</a> : '기사님께 먼저 연락'}해 주세요.
      </p>
    </Sheet>
  )
}

/* ───────────── 공통 줄 ───────────── */
function Stop({ mark, tone, label, sub, addr }) {
  const w = (addr ?? '-').split(' ')
  return (
    <li className="flex items-start gap-3">
      <span className={`mt-[22px] grid h-[22px] w-[22px] shrink-0 place-items-center rounded text-[12px] font-bold text-white ${tone}`} aria-hidden="true">{mark}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-slate-500">{sub}</p>
        <p className="mt-1 text-[16px] leading-snug">
          <span className="sr-only">{label}지 </span>
          <b className="font-bold text-slate-900">{w.slice(0, 2).join(' ')}</b>
          {w.length > 2 && <span className="text-slate-600"> {w.slice(2).join(' ')}</span>}
        </p>
      </div>
      <span className="mt-[18px]"><MapLink addr={addr} /></span>
    </li>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-slate-600">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children ?? '-'}</dd>
    </div>
  )
}
