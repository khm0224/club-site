import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { acceptRequest, getOpenRequest } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, InfoRow, Loading, Route, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

// 기사: 요청 상세 + 수락. eligibility 로 수락 가능 여부를 미리 보여줍니다.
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

  return (
    <>
      <Link to="/driver/open" className="mb-4 inline-block text-sm font-semibold text-slate-500 hover:text-slate-800">← 요청 찾기</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-500">{data.companyName ?? '화주'} · 요청 #{data.shipmentId}</p>
              <ShipmentBadge status={data.status} />
            </div>
            <div className="mt-4 text-base"><Route from={data.pickupAddress} to={data.deliveryAddress} /></div>
            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
              <InfoRow label="거리">{num(data.distanceKm, 'km')}</InfoRow>
              <InfoRow label="상차 희망">{dateTime(data.pickupAt)}</InfoRow>
              <InfoRow label="도착 기한">{dateTime(data.deliveryDueAt)}</InfoRow>
            </div>
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">화물 · 차량 조건</h2>
            <div className="divide-y divide-slate-100">
              <InfoRow label="화물 종류">{data.cargoType}</InfoRow>
              <InfoRow label="무게">{num(data.cargoWeight, 'kg')}</InfoRow>
              <InfoRow label="필요 차종">{vehicleLabel(data.requiredVehicleType)}</InfoRow>
              <InfoRow label="필요 톤수">{num(data.requiredTonnage, 't 이상')}</InfoRow>
              <InfoRow label="요청 사항">{data.memo}</InfoRow>
            </div>
            <p className="mt-3 text-xs text-slate-500">받는 분 연락처는 수락 후에 보입니다.</p>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <p className="text-sm text-slate-500">운송비</p>
            <p className="mt-1 text-3xl font-extrabold text-indigo-700">{won(data.estimatedFee)}</p>

            <ul className="mt-5 space-y-2 text-sm">
              <Check ok={e.drivable} text={e.drivable ? '운행 가능 상태' : '운행 불가 상태 — 차량 · 내 정보에서 켜 주세요'} />
              <Check ok={e.hasSuitableVehicle} text={e.hasSuitableVehicle ? `조건에 맞는 차량: ${e.suitablePlateNumber}` : '조건에 맞는 운행 가능 차량이 없어요'} />
            </ul>

            <div className="mt-5"><Alert>{error}</Alert></div>
            <Button className="mt-3 w-full py-3" onClick={onAccept} disabled={!open || !e.canAccept || busy}>
              {!open ? '이미 배차된 요청' : busy ? '수락 중…' : '요청 수락'}
            </Button>
            {!e.hasSuitableVehicle && <Link to="/driver/vehicles" className="mt-3 block text-center text-sm font-semibold text-indigo-700">차량 등록하러 가기</Link>}
          </Card>
        </div>
      </div>
    </>
  )
}

function Check({ ok, text }) {
  return (
    <li className={`flex items-start gap-2 ${ok ? 'text-emerald-700' : 'text-rose-600'}`}>
      <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] text-white ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`}>{ok ? '✓' : '!'}</span>
      {text}
    </li>
  )
}
