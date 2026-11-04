import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cancelRequest, getRequest } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, FOCUS, Loading, Sheet, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

// 요청 상세 — 진행 타임라인(요청 → 수락 → 출발 → 상차 → 하차)과 배차 기사 정보
// 화주가 이 화면에서 제일 궁금한 것: "지금 어디까지 왔지?", "누가 오지? 연락처는?" → 둘을 맨 위에.
export default function RequestDetailPage() {
  const { id } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const res = await getRequest(id)
      setData(res.data)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  // 처음·주소 바뀔 때 불러오기 (빠르게 다른 요청으로 넘어가면 늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getRequest(id)
      .then((res) => alive && setData(res.data))
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [id])

  const onCancel = async () => {
    if (!window.confirm('이 요청을 취소할까요? 취소하면 기사 목록에서 사라집니다.')) return
    setBusy(true)
    try { await cancelRequest(id); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  if (!data) return error ? <Alert>{error}</Alert> : <Loading />

  const d = data.dispatch
  const steps = [
    { label: '요청 등록', at: data.requestedAt },
    { label: '기사 수락', at: d?.acceptedAt },
    { label: '출발', at: d?.departedAt },
    { label: '상차', at: d?.pickedUpAt },
    { label: '하차 완료', at: d?.completedAt },
  ]
  const canceled = data.status === 'CANCELED'
  const curIdx = steps.reduce((a, s, i) => (s.at ? i : a), 0)

  return (
    <>
      <AppTitle
        back={
          <Link to="/company/requests" className={`mb-3 inline-flex items-center gap-1 rounded text-[14px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            요청 목록
          </Link>
        }
        title={<span className="flex flex-wrap items-center gap-3">요청 #{data.shipmentId} <ShipmentBadge status={data.status} /></span>}
        desc={`${dateTime(data.requestedAt)} 등록`}
        right={data.status === 'REQUESTED' && <Button variant="danger" onClick={onCancel} disabled={busy}>요청 취소하기</Button>}
      />
      <Alert>{error}</Alert>

      {/* 진행 상황: 가로 단계 */}
      <Sheet title="진행 상황" className="mb-4">
        {canceled ? (
          <p className="px-5 py-5 text-[15px] text-slate-700">취소된 요청이에요.</p>
        ) : (
          <ol className="grid grid-cols-5 px-3 py-5 sm:px-5" aria-label="진행 단계">
            {steps.map((s, i) => {
              const done = !!s.at
              const cur = i === curIdx
              return (
                <li key={s.label} className="relative text-center" aria-current={cur ? 'step' : undefined}>
                  {i > 0 && <span className={`absolute right-1/2 top-[9px] h-0.5 w-full ${done ? 'bg-indigo-600' : 'bg-slate-200'}`} aria-hidden="true" />}
                  <span
                    className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : 'border-2 border-slate-300 bg-white'}`}
                    aria-hidden="true"
                  >
                    {done && !cur && <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
                  </span>
                  <span className={`mt-2 block text-[13px] font-semibold sm:text-[14px] ${done ? 'text-slate-900' : 'text-slate-500'}`}>{s.label}</span>
                  <span className="block text-[12px] tabular-nums text-slate-600 sm:text-[13px]">{s.at ? dateTime(s.at) : '대기'}</span>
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
              <Row label="받는 분">{data.receiverName ? `${data.receiverName} ${data.receiverPhone ?? ''}` : '-'}</Row>
            </dl>
          </Sheet>

          <Sheet title="화물" bodyClassName="px-5 py-2">
            <dl className="divide-y divide-slate-100 text-[15px]">
              <Row label="화물 종류">{data.cargoType}</Row>
              <Row label="무게">{num(data.cargoWeight, 'kg')}</Row>
              <Row label="필요 차량">{vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')}</Row>
              <Row label="요청 사항">{data.memo}</Row>
            </dl>
          </Sheet>
        </div>

        <div className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <Sheet bodyClassName="px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">운송비</p>
            <p className="mt-1 text-[30px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFee)}</p>
            <p className="mt-1 text-[13px] text-slate-600">요청할 때 본 금액 그대로예요.</p>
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
