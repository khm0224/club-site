import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { cancelRequest, estimateFee, getRequest } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, CargoTag, FOCUS, Loading, Sheet, ShipmentBadge, VehicleTag } from '../../components/common/ui'
import { dateTime, elapsedText, num, shortAddr, toMs, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

// 자동 새로고침할 상태 (ver18: 운송 중 = PICKED_UP, 하차 완료 = DELIVERED 는 화주 완료 확인 대기)
const ACTIVE = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED']
// 다음 단계 아래에 쓰는 지금 하는 일 (단계 순서: 요청 등록 → 기사 수락 → 출발 → 상차 → 하차 완료)
const NEXT_WORD = ['', '기사님 찾는 중', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']

// 요청 상세 — 진행 타임라인(요청 → 수락 → 출발 → 상차 → 하차)과 배차 기사 정보
// 화주가 이 화면에서 제일 궁금한 것: "지금 어디까지 왔지?", "누가 오지? 연락처는?" → 둘을 맨 위에.
export default function RequestDetailPage() {
  const [confirm, confirmDialog] = useConfirm()
  const { id } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null) // 마지막으로 불러온 시각
  const [now, setNow] = useState(() => Date.now()) // "n분 전" 표시용 시계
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
  // 처음·주소 바뀔 때 불러오기 (빠르게 다른 요청으로 넘어가면 늦게 온 이전 응답은 버림)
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

  // ③ 진행 중이면 30초마다 조용히 다시 불러오기 (탭이 안 보일 땐 쉼) + 10초마다 "n초 전" 갱신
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

  // ⑥ 요금 구성: 등록 때와 같은 조건으로 요금 미리보기 API를 한 번 불러 항목별로 보여 줌
  const feeKey = data ? JSON.stringify([data.distanceKm, data.requiredTonnage, data.requiredVehicleType, data.cargoTemperature, data.fragile]) : null
  useEffect(() => {
    if (!feeKey) return
    let alive = true
    const [distanceKm, requiredTonnage, requiredVehicleType, cargoTemperature, fragile] = JSON.parse(feeKey)
    estimateFee({ distanceKm, requiredTonnage, requiredVehicleType, cargoTemperature, fragile })
      .then((res) => alive && setFeeParts(res.data))
      .catch(() => alive && setFeeParts(null))
    return () => { alive = false }
  }, [feeKey])

  // ① 같은 조건으로 다시 요청: 날짜만 비우고 등록 화면으로 넘김
  const onCopy = () => navigate('/company/requests/new', { state: { copy: data } })

  const onCancel = async () => {
    const ok = await confirm({ title: '이 요청을 취소할까요?', desc: '취소하면 기사님 목록에서 바로 사라지고, 되돌릴 수 없어요.', okLabel: '요청 취소', cancelLabel: '돌아가기', danger: true })
    if (!ok) return
    setBusy(true)
    try { await cancelRequest(id); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Loading />

  const d = data.assignment
  const steps = [
    { label: '요청 등록', at: data.requestedAt },
    { label: '기사 수락', at: d?.acceptedAt },
    { label: '출발', at: d?.departedAt },
    { label: '상차', at: d?.pickedUpAt },
    { label: '하차 완료', at: d?.deliveredAt },
  ]
  const canceled = data.status === 'CANCELLED'
  const curIdx = steps.reduce((a, s, i) => (s.at ? i : a), 0)
  // ② 배차 지연: 등록하고 1시간이 넘도록 배차 대기면 안내
  const waitedMs = data.status === 'REQUESTED' && toMs(data.requestedAt) != null ? now - toMs(data.requestedAt) : 0
  const late = waitedMs > 60 * 60 * 1000
  const feeRows = feeParts && [
    ['기본 요금', feeParts.baseFee], ['거리 요금', feeParts.distanceFee], ['톤수 요금', feeParts.tonnageFee],
    ['차종 추가', feeParts.vehicleFee], ['화물 추가', feeParts.cargoFee],
  ]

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
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onCopy}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 8h11v11H8zM5 16V5h11" /></svg>
              같은 조건으로 다시 요청
            </Button>
            {data.status === 'REQUESTED' && <Button variant="danger" onClick={onCancel} disabled={busy}>요청 취소하기</Button>}
          </div>
        }
      />
      <Alert>{error}</Alert>

      {late && (
        <div className="mb-4 flex flex-wrap items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-5 py-4" role="status">
          <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-amber-900">등록한 지 {elapsedText(waitedMs)}째 기사님을 기다리고 있어요</p>
            <p className="mt-0.5 text-[14px] text-amber-800">상차 시각에 여유를 두거나, 이 요청을 취소하고 차종 · 톤수 조건을 넓혀 다시 요청해 보세요.</p>
          </div>
        </div>
      )}

      {/* 진행 상황: 가로 단계 */}
      <Sheet
        title="진행 상황"
        className="mb-4"
        right={ACTIVE.includes(data.status) && updatedAt && (
          <span className="flex items-center gap-2 text-[13px] text-slate-500">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {elapsedText(now - updatedAt) === '방금' ? '방금' : `${elapsedText(now - updatedAt)} 전`} 업데이트 · 30초마다 자동
            <button type="button" onClick={load} className={`rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>새로고침</button>
          </span>
        )}
      >
        {canceled ? (
          <p className="px-5 py-5 text-[15px] text-slate-700">취소된 요청이에요.</p>
        ) : (
          <ol className="grid grid-cols-5 px-3 py-5 sm:px-5" aria-label="진행 단계">
            {steps.map((s, i) => {
              const done = !!s.at
              const finished = data.status === 'DELIVERED' || data.status === 'COMPLETED' // 타임라인 끝 = 하차 완료
              const cur = i === curIdx && !finished
              const next = i === curIdx + 1 // 지금 진행 중인 구간의 끝 단계
              return (
                <li key={s.label} className="relative text-center" aria-current={cur ? 'step' : undefined}>
                  {/* 이어진 선: 끝난 구간은 진한 색, 진행 중인 구간은 빛이 왼→오로 흐름, 남은 구간은 회색 */}
                  {i > 0 && (
                    <span
                      className={`absolute right-1/2 top-[9px] h-0.5 w-full overflow-hidden ${done ? 'bg-indigo-600' : next ? 'bg-indigo-100' : 'bg-slate-200'}`}
                      aria-hidden="true"
                    >
                      {next && <span className="step-flow absolute inset-0" />}
                    </span>
                  )}
                  <span
                    className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : next ? 'border-2 border-indigo-300 bg-white' : 'border-2 border-slate-300 bg-white'}`}
                    aria-hidden="true"
                  >
                    {/* 지금 단계: 은은하게 퍼지는 빛 */}
                    {cur && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500 opacity-40 motion-reduce:hidden" />}
                    {done && !cur && <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
                    {/* 다음 단계: 가운데 점이 깜빡 */}
                    {next && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500 motion-reduce:animate-none" />}
                  </span>
                  <span className={`mt-2 block text-[13px] font-semibold sm:text-[14px] ${done ? 'text-slate-900' : next ? 'text-indigo-700' : 'text-slate-500'}`}>{s.label}</span>
                  <span className={`block text-[12px] tabular-nums sm:text-[13px] ${next ? 'font-semibold text-indigo-600' : 'text-slate-600'}`}>
                    {s.at ? dateTime(s.at) : next ? <>{NEXT_WORD[i]}<span className="step-dots" aria-hidden="true" /></> : '대기'}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </Sheet>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Sheet title="경로" bodyClassName="px-5 pb-2 pt-4">
            <ol className="relative space-y-4 pl-6 text-[16px] text-slate-900">
              <span className="absolute bottom-3 left-[6px] top-3 w-px bg-slate-300" aria-hidden="true" />
              <li className="relative">
                <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full bg-indigo-600" aria-hidden="true" />
                <span className="block text-[13px] font-semibold text-slate-600">상차 · {dateTime(data.pickupAt)}</span>
                {data.pickupAddress}
              </li>
              <li className="relative">
                <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full border-2 border-indigo-600 bg-white" aria-hidden="true" />
                <span className="block text-[13px] font-semibold text-slate-600">하차 · 기한 {dateTime(data.deliveryDueAt)}</span>
                {data.deliveryAddress}
              </li>
            </ol>
            <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-[15px]">
              <Row label="거리">{num(data.distanceKm, 'km')}</Row>
              <Row label="받는 분">{data.deliveryContactName ? `${data.deliveryContactName} ${data.deliveryContactPhone ?? ''}` : '-'}</Row>
            </dl>
          </Sheet>

          <Sheet title="화물" bodyClassName="px-5 py-2">
            <dl className="divide-y divide-slate-100 text-[15px]">
              <Row label="품목"><CargoTag type={data.cargoType} temperature={data.cargoTemperature} fragile={data.fragile} size="sm" /></Row>
              <Row label="무게">{num(data.cargoWeightKg, 'kg')}</Row>
              <Row label="필요 차량"><VehicleTag type={data.requiredVehicleType} label={vehicleLabel(data.requiredVehicleType)} ton={num(data.requiredTonnage, '톤')} /></Row>
              <Row label="요청 사항">{data.notes}</Row>
            </dl>
          </Sheet>
        </div>

        <div className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <Sheet bodyClassName="px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">운송비</p>
            <p className="mt-1 text-[30px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
            <p className="mt-1 text-[13px] text-slate-600">요청할 때 본 금액 그대로예요. 추가 요금 없음.</p>
            {feeRows && (
              <details className="group mt-4 border-t border-slate-100 pt-3">
                <summary className={`flex cursor-pointer list-none items-center justify-between rounded text-[14px] font-semibold text-slate-700 hover:text-slate-900 ${FOCUS}`}>
                  요금 구성 보기
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </summary>
                <dl className="mt-3 space-y-2 text-[14px]">
                  {feeRows.map(([k, v]) => (
                    <div key={k} className="flex justify-between">
                      <dt className="text-slate-600">{k}</dt>
                      <dd className={`tabular-nums ${v ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{won(v)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-[12px] leading-relaxed text-slate-500">지금 요금표로 같은 조건을 다시 계산한 구성이에요. 요금표가 바뀌었다면 위 확정 금액과 다를 수 있어요.</p>
              </details>
            )}
          </Sheet>

          <Sheet title="배차 기사" bodyClassName="px-5 py-4">
            {d ? (
              <>
                <p className="text-[18px] font-bold text-slate-900">{d.driverName}</p>
                <p className="mt-1 text-[14px] text-slate-600">{d.plateNumber ? `${d.plateNumber} · ${vehicleLabel(d.vehicleType)} ${num(d.tonnage, '톤')}` : '-'}</p>
                {d.driverPhone && (
                  <a href={`tel:${d.driverPhone}`} className={`mt-4 flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 text-[15px] font-semibold text-slate-900 hover:bg-slate-50 ${FOCUS}`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                    {d.driverPhone}
                  </a>
                )}
              </>
            ) : (
              <p className="text-[15px] text-slate-700">{canceled ? '배차되지 않았어요.' : '조건이 맞는 기사님이 수락하면 여기에 이름과 연락처가 나와요.'}</p>
            )}
          </Sheet>
        </div>
      </div>
    </>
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
