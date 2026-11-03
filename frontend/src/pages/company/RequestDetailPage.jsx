import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cancelRequest, getRequest } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, InfoRow, Loading, PageTitle, Route, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

// 요청 상세 — 진행 타임라인(요청 → 수락 → 출발 → 상차 → 하차)과 배차 기사 정보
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
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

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

  return (
    <>
      <Link to="/company/requests" className="mb-4 inline-block text-sm font-semibold text-slate-500 hover:text-slate-800">← 요청 목록</Link>
      <PageTitle
        title={<span className="flex flex-wrap items-center gap-3">요청 #{data.shipmentId} <ShipmentBadge status={data.status} /></span>}
        desc={`${dateTime(data.requestedAt)} 등록`}
        right={data.status === 'REQUESTED' && <Button variant="danger" onClick={onCancel} disabled={busy}>요청 취소</Button>}
      />
      <Alert>{error}</Alert>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* 진행 타임라인 */}
          <Card>
            <h2 className="mb-5 font-bold">진행 상황</h2>
            {canceled ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">취소된 요청입니다.</p>
            ) : (
              <ol className="grid gap-4 sm:grid-cols-5">
                {steps.map((s, i) => {
                  const done = !!s.at
                  const current = done && !steps[i + 1]?.at
                  return (
                    <li key={s.label} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
                      <div className={`h-2 w-2 shrink-0 rounded-full sm:h-1.5 sm:w-full ${done ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                      <div>
                        <p className={`text-sm font-semibold ${current ? 'text-indigo-700' : done ? 'text-slate-800' : 'text-slate-400'}`}>{s.label}</p>
                        <p className="text-xs text-slate-400">{s.at ? dateTime(s.at) : '대기'}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </Card>

          <Card>
            <h2 className="mb-4 font-bold">경로</h2>
            <Route from={data.pickupAddress} to={data.deliveryAddress} />
            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
              <InfoRow label="거리">{num(data.distanceKm, 'km')}</InfoRow>
              <InfoRow label="상차 희망">{dateTime(data.pickupAt)}</InfoRow>
              <InfoRow label="도착 기한">{dateTime(data.deliveryDueAt)}</InfoRow>
              <InfoRow label="받는 분">{data.receiverName ? `${data.receiverName} ${data.receiverPhone ?? ''}` : '-'}</InfoRow>
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 font-bold">화물</h2>
            <div className="divide-y divide-slate-100">
              <InfoRow label="화물 종류">{data.cargoType}</InfoRow>
              <InfoRow label="무게">{num(data.cargoWeight, 'kg')}</InfoRow>
              <InfoRow label="필요 차량">{vehicleLabel(data.requiredVehicleType)} · {num(data.requiredTonnage, 't')}</InfoRow>
              <InfoRow label="요청 사항">{data.memo}</InfoRow>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <p className="text-sm text-slate-500">운송비</p>
            <p className="mt-1 text-3xl font-extrabold text-indigo-700">{won(data.estimatedFee)}</p>
          </Card>
          <Card>
            <h2 className="mb-3 font-bold">배차 기사</h2>
            {d ? (
              <div className="divide-y divide-slate-100">
                <InfoRow label="이름">{d.driverName}</InfoRow>
                <InfoRow label="연락처">{d.driverPhone ? <a href={`tel:${d.driverPhone}`} className="text-indigo-700">{d.driverPhone}</a> : '-'}</InfoRow>
                <InfoRow label="차량">{d.plateNumber ? `${d.plateNumber} · ${vehicleLabel(d.vehicleType)} ${num(d.tonnage, 't')}` : '-'}</InfoRow>
              </div>
            ) : (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-700">{canceled ? '배차되지 않았습니다.' : '기사님의 수락을 기다리고 있어요.'}</p>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
