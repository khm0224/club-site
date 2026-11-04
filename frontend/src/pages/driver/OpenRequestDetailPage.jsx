import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { acceptRequest, getOpenRequest } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Loading, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

// 기사: 요청 상세 + 수락. eligibility 로 수락 가능 여부를 미리 보여줍니다.
// 휴대폰에서는 운송비와 수락 버튼이 화면 아래(탭바 위)에 고정되어 스크롤하지 않아도 누를 수 있다.
export default function OpenRequestDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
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
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const onAccept = async () => {
    if (!window.confirm('이 요청을 수락할까요?')) return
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
  const e = data.eligibility
  const open = data.status === 'REQUESTED'
  const label = !open ? '이미 배차된 요청이에요' : busy ? '수락 중…' : '이 요청 수락하기'
  const disabled = !open || !e.canAccept || busy

  return (
    <div className="pb-28 lg:pb-0">
      <Link to="/driver/open" className={`mb-4 inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        요청 찾기
      </Link>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="space-y-4">
          {/* 요금 + 경로 */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-slate-600">{data.companyName ?? '화주'} 요청</p>
              <ShipmentBadge status={data.status} />
            </div>
            <p className="mt-2 text-[34px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(data.estimatedFee)}</p>

            <ol className="relative mt-6 space-y-4 pl-6 text-[17px] text-slate-900">
              <span className="absolute bottom-3 left-[6px] top-3 w-px bg-slate-300" aria-hidden="true" />
              <li className="relative">
                <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full bg-indigo-600" aria-hidden="true" />
                <span className="block text-[13px] font-semibold text-slate-600">출발 · 상차 {dateTime(data.pickupAt)}</span>
                {data.pickupAddress}
              </li>
              <li className="relative">
                <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full border-2 border-indigo-600 bg-white" aria-hidden="true" />
                <span className="block text-[13px] font-semibold text-slate-600">도착 · 기한 {dateTime(data.deliveryDueAt)}</span>
                {data.deliveryAddress}
              </li>
            </ol>

            {/* 핵심 숫자 3칸 */}
            <dl className="mt-6 grid grid-cols-3 divide-x divide-slate-200 rounded-xl bg-page py-3 text-center">
              <Fact label="거리" value={num(data.distanceKm, 'km')} />
              <Fact label="필요 차량" value={`${vehicleLabel(data.requiredVehicleType)} ${num(data.requiredTonnage, '톤')}`} />
              <Fact label="무게" value={num(data.cargoWeight, 'kg')} />
            </dl>
          </section>

          {/* 화물 */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
            <h2 className="text-[17px] font-bold text-slate-900">화물</h2>
            <dl className="mt-3 divide-y divide-slate-100 text-[15px]">
              <Row label="종류">{data.cargoType}</Row>
              <Row label="필요 톤수">{num(data.requiredTonnage, '톤 이상')}</Row>
              <Row label="요청 사항">{data.memo}</Row>
            </dl>
            <p className="mt-3 text-[13px] text-slate-600">받는 분 연락처는 수락한 뒤에 보여요.</p>
          </section>
        </div>

        {/* 수락 판단: 내가 받을 수 있는지 + 버튼 */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
            <h2 className="text-[17px] font-bold text-slate-900">수락할 수 있는지</h2>
            <ul className="mt-3 space-y-2.5 text-[15px]">
              <Check ok={e.verified} text={e.verified ? '기사 인증을 마쳤어요' : '기사 인증이 필요해요'} />
              <Check ok={e.drivable} text={e.drivable ? '운행 가능 상태예요' : '운행 불가 상태예요. 내 정보에서 켜 주세요'} />
              <Check ok={e.hasSuitableVehicle} text={e.hasSuitableVehicle ? `조건에 맞는 차량 ${e.suitablePlateNumber}` : '조건에 맞는 승인된 운행 가능 차량이 없어요'} />
            </ul>
            {!e.verified ? (
              <Link to="/driver/verify" className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>기사 인증하러 가기</Link>
            ) : !e.hasSuitableVehicle && (
              <Link to="/driver/vehicles" className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>차량 등록하러 가기</Link>
            )}
            <div className="mt-4"><Alert>{error}</Alert></div>

            {/* PC: 카드 안 버튼 */}
            <Button size="lg" className="mt-4 hidden h-14 w-full text-[17px] lg:flex" onClick={onAccept} disabled={disabled}>{label}</Button>
          </section>
        </aside>
      </div>

      {/* 휴대폰: 탭바 위에 고정된 운송비 + 수락 버튼 */}
      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-slate-200 bg-white px-4 py-3 md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <div className="shrink-0">
            <p className="text-[12px] text-slate-600">운송비</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFee)}</p>
          </div>
          <Button size="lg" className="h-13 flex-1 text-[16px]" onClick={onAccept} disabled={disabled}>{label}</Button>
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value }) {
  return (
    <div className="px-2">
      <dt className="text-[12px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-slate-900">{value}</dd>
    </div>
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
