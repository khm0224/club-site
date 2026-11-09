import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { acceptRequest, getOpenRequest } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, CargoTag, FOCUS, InfoRow, Loading, MapLink, RouteLines, ShipmentBadge, SoonTag, VehicleTag } from '../../components/common/ui'
import { dateTime, driveTime, num, perKm, pickupSoon, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

/*
 * 기사: 요청 상세 + 수락. eligibility 로 수락 가능 여부를 미리 보여줍니다.
 * 위에서 아래로: 요금(+km당) → 경로(길찾기) → 핵심 숫자 → 화물 → 수락 판단
 * 휴대폰에서는 운송비와 수락 버튼이 화면 아래(탭바 위)에 고정되어 스크롤하지 않아도 누를 수 있다.
 * 데이터: getOpenRequest(id) / acceptRequest(id) 그대로
 */
export default function OpenRequestDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const res = await getOpenRequest(id)
      setData(res.data)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  // 처음·주소 바뀔 때 불러오기 (늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getOpenRequest(id)
      .then((res) => alive && setData(res.data))
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [id])

  const onAccept = async () => {
    const ok = await confirm({
      title: '이 요청을 수락할까요?',
      desc: '수락하면 바로 진행 중으로 넘어가요.',
      rows: [['운송비', won(data.estimatedFare)], ['출발', data.pickupAddress], ['도착', data.deliveryAddress], ['상차', dateTime(data.pickupAt)]],
      okLabel: '수락하기',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      await acceptRequest(id)
      navigate('/driver/ongoing', { replace: true })
    } catch (err) {
      setError(errorMessage(err)) // 409: 다른 기사가 먼저 수락
      await load() // 최신 상태 다시 보기
    } finally {
      setBusy(false)
    }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  const e = data.eligibility ?? {} // 응답에 수락 조건이 빠져도 화면이 깨지지 않게
  const open = data.status === 'REQUESTED'
  const label = !open ? '이미 배차된 요청이에요' : busy ? '수락 중…' : '이 요청 수락하기'
  const disabled = !open || !e.canAccept || busy
  const unit = perKm(data.estimatedFare, data.distanceKm) // 목록과 같은 기준 (5km 미만은 숨김)

  return (
    <div className="pb-28 lg:pb-0">
      {confirmDialog}
      <h1 className="sr-only">요청 상세</h1>
      <Link to="/driver/open" className={`mb-4 inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        요청 찾기
      </Link>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="space-y-4">
          {/* 요금 + 경로 */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-slate-600">{data.companyName ?? '화주'} · 요청번호 {data.shipmentId}</p>
              <span className="flex items-center"><ShipmentBadge status={data.status} />{pickupSoon(data.status, data.pickupAt) && <SoonTag at={data.pickupAt} />}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-[34px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
              {unit && <p className="text-[15px] font-semibold tabular-nums text-indigo-700">km당 {num(unit)}원</p>}
            </div>

            <div className="mt-6">
              <RouteLines
                size="lg"
                from={data.pickupAddress}
                to={data.deliveryAddress}
                fromSub={`출발 · 상차 ${dateTime(data.pickupAt)}`}
                toSub={`도착 · 기한 ${dateTime(data.deliveryDueAt)}`}
                fromAction={<MapLink addr={data.pickupAddress} />}
                toAction={<MapLink addr={data.deliveryAddress} />}
              />
            </div>

            {/* 핵심 숫자 3칸 */}
            <dl className="mt-6 grid grid-cols-3 divide-x divide-slate-200 rounded-lg bg-page py-3 text-center">
              <Fact label="거리" value={num(data.distanceKm, 'km')} sub={driveTime(data.distanceKm)} />
              <Fact label="필요 차량" value={`${vehicleLabel(data.requiredVehicleType)} ${num(data.requiredTonnage, '톤')}`} />
              <Fact label="무게" value={num(data.cargoWeightKg, 'kg')} />
            </dl>
          </section>

          {/* 화물 */}
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <h2 className="border-b border-slate-100 px-5 py-4 text-[17px] font-bold text-slate-900 sm:px-6">화물</h2>
            <dl>
              <InfoRow w={88} label="종류"><CargoTag type={data.cargoType} temperature={data.cargoTemperature} fragile={data.fragile} size="sm" /></InfoRow>
              <InfoRow w={88} label="필요 차량"><VehicleTag type={data.requiredVehicleType} label={vehicleLabel(data.requiredVehicleType)} ton={num(data.requiredTonnage, '톤 이상')} /></InfoRow>
              <InfoRow w={88} label="요청 사항">{data.notes}</InfoRow>
            </dl>
            <p className="border-t border-slate-100 px-5 py-3 text-[13px] text-slate-500 sm:px-6">받는 분 연락처는 수락한 뒤에 보여요.</p>
          </section>
        </div>

        {/* 수락 판단: 내가 받을 수 있는지 + 버튼 */}
        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <section className={`rounded-lg border p-5 sm:p-6 ${e.canAccept && open ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
            <h2 className="text-[17px] font-bold text-slate-900">{e.canAccept && open ? '수락할 수 있어요' : '수락 전에 확인해 주세요'}</h2>
            <ul className="mt-3 space-y-2.5 text-[15px]">
              <Check ok={e.verified} text={e.verified ? '기사 인증을 마쳤어요' : '기사 인증이 필요해요'} />
              <Check ok={e.drivable} text={e.drivable ? '운행 가능 상태예요' : '운행이 꺼져 있어요. 요청 찾기 맨 위에서 켤 수 있어요'} />
              <Check ok={e.hasSuitableVehicle} text={e.hasSuitableVehicle ? `조건에 맞는 차량 ${e.suitablePlateNumber}` : '조건에 맞는 승인된 운행 가능 차량이 없어요'} />
            </ul>
            {!e.verified ? (
              <Link to="/driver/verify" className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>기사 인증하러 가기</Link>
            ) : (!e.hasSuitableVehicle || !e.drivable) && (
              <Link to={!e.hasSuitableVehicle ? '/driver/vehicles/new' : '/driver/open'} className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>
                {!e.hasSuitableVehicle ? '맞는 차량 등록하러 가기' : '운행 상태 켜러 가기'}
              </Link>
            )}
            <div className="mt-4"><Alert>{error}</Alert></div>

            {/* PC: 카드 안 버튼 */}
            <Button size="lg" className="mt-4 hidden h-14 w-full text-[17px] lg:flex" onClick={onAccept} disabled={disabled}>{label}</Button>
          </section>
        </aside>
      </div>

      {/* 휴대폰: 탭바 위에 고정된 운송비 + 수락 버튼 */}
      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <div className="shrink-0">
            <p className="text-[12px] text-slate-600">운송비</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
          </div>
          <Button size="lg" className="h-13 flex-1 text-[16px]" onClick={onAccept} disabled={disabled}>{label}</Button>
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value, sub }) {
  return (
    <div className="px-2">
      <dt className="text-[12px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-slate-900">
        {value}
        {sub && <span className="mt-0.5 block text-[12px] font-medium text-slate-500">{sub} 운행</span>}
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
