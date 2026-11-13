import { Link } from 'react-router-dom'
import { CargoTag, FOCUS, MapLink, Sheet, ShipmentBadge } from '../common/ui'
import { cargoTypeLabel, num, packagingLabel, packagingCountUnit, packagingQuantitySummary, paymentLabel, temperatureLabel, vehicleLabel, won } from '../../utils/format'

const PILL = 'inline-flex items-center rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700'
const WORK = { PICKUP: '상차', DROPOFF: '하차', BOTH: '상차 · 하차' }

function Contact({ name, phone }) {
  return <span>{name || '—'}{phone && <a href={`tel:${phone}`} className={`ml-2 rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{phone}</a>}</span>
}

/** 요청에 저장된 경유지 순서와 예정 시각을 사용합니다. 계산한 도착 예상과 구분합니다. */
export function RequestRouteCard({ data, when, driveTime, publicView = false }) {
  const stops = data.stops ?? []
  const points = [
    { key: 'pickup', label: '최초 상차지', address: data.pickupAddress, detailAddress: data.pickupDetailAddress,
      contactName: data.pickupContactName, contactPhone: data.pickupContactPhone, timeLabel: '상차 예정', at: data.pickupAt, memo: data.pickupMemo },
    ...stops.map((stop) => ({ ...stop, key: stop.stopId, label: `경유지 ${stop.seq}`, timeLabel: '경유 예정', at: stop.scheduledAt })),
    { key: 'delivery', label: '최종 목적지', address: data.deliveryAddress, detailAddress: data.deliveryDetailAddress,
      contactName: data.deliveryContactName, contactPhone: data.deliveryContactPhone, timeLabel: data.tripType === 'ROUND_TRIP' ? '납품 예정' : '하차 기한', at: data.tripType === 'ROUND_TRIP' ? data.deliveryAt : data.deliveryDueAt, memo: data.deliveryMemo },
    ...(data.tripType === 'ROUND_TRIP' ? [{ key: 'return', label: '복귀지 (출발지)', address: data.pickupAddress, detailAddress: data.pickupDetailAddress,
      contactName: data.pickupContactName, contactPhone: data.pickupContactPhone, timeLabel: '복귀 기한', at: data.deliveryDueAt, memo: data.pickupMemo }] : []),
  ]
  return (
    <Sheet title={`운송 경로 (${points.length}개 지점)`} bodyClassName="px-5 py-1">
      <ol className="relative ml-1 border-l-2 border-violet-100 pl-5">
        {points.map((point, index) => (
          <li key={point.key} className="relative border-b border-slate-100 py-4 last:border-b-0">
            <span className={`absolute -left-[27px] top-5 size-3 rounded-full border-2 border-violet-600 ${index === 0 ? 'bg-violet-600' : 'bg-white'}`} aria-hidden="true" />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={PILL}>{point.label}</span>
                  {point.stopType && <span className="text-xs font-semibold text-violet-700">{WORK[point.stopType] ?? point.stopType}</span>}
                  <p className="break-words text-[15px] font-bold text-slate-900">{point.address || '—'}</p>
                </div>
                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-slate-600">
                  <div className="flex gap-2"><dt>상세 주소</dt><dd>{point.detailAddress || '—'}</dd></div>
                  {!publicView && <div className="flex flex-wrap gap-2"><dt>{point.key === 'pickup' ? '상차 담당자' : point.key === 'delivery' ? '하차 담당자' : '대표 담당자'}</dt><dd><Contact name={point.contactName} phone={point.contactPhone} /></dd></div>}
                  <div className="flex gap-2"><dt>{point.timeLabel}</dt><dd className="font-medium text-slate-900">{point.at ? when(point.at) : '—'}</dd></div>
                </dl>
                {point.memo && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{point.memo}</p>}
              </div>
              {point.address && <MapLink addr={point.address} />}
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-slate-100 py-3 text-sm font-medium text-slate-700">총 {num(data.distanceKm, 'km')} · {driveTime(data.distanceKm) ?? '운행 시간 미산정'}</p>
      {publicView && <p className="pb-3 text-xs text-slate-500">담당자 연락처는 수락 후 내 운송에서 확인할 수 있습니다.</p>}
    </Sheet>
  )
}

/** NULL 지점은 최초/최종 지점으로 해석합니다. 무게를 다시 계산하지 않고 저장된 분할 행을 표시합니다. */
export function RequestCargoCard({ data }) {
  const items = data.cargoItems ?? []
  const stopLabels = new Map((data.stops ?? []).map((stop) => [stop.stopId, `경유지 ${stop.seq}`]))
  const pointLabel = (id, fallback) => id == null ? fallback : (stopLabels.get(id) ?? '경유지')
  return (
    <Sheet title="개별 화물 · 이 차량 배정분" right={<span className={PILL}>차량 1대 기준</span>} bodyClassName="px-5 py-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-sm">
          <caption className="sr-only">현재 차량의 화물별 운송 온도·상하차 지점·수량·무게</caption>
          <thead className="bg-violet-50/70 text-xs text-slate-600"><tr>
            {['화물', '온도', '상차 → 하차', '수량', '무게'].map((label, index) => <th key={label} scope="col" className={`px-3 py-2 font-semibold ${index === 4 ? 'text-right' : index === 1 || index === 2 ? 'text-center' : ''}`}>{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.cargoItemId}>
                <td className="px-3 py-3 font-medium">{item.name}{item.description && <p className="mt-1 text-xs font-normal text-slate-500">{item.description}</p>}</td>
                <td className="px-3 py-3 text-center">{temperatureLabel(data.cargoTemperature)}</td>
                <td className="px-3 py-3 text-center text-slate-600">{pointLabel(item.pickupStopId, item.returnsToOrigin ? '최종 납품지' : '최초 상차지')} → {item.returnsToOrigin ? '복귀지 (출발지)' : pointLabel(item.deliveryStopId, '최종 하차지')}</td>
                <td className="px-3 py-3 text-left tabular-nums">{num(item.quantity)} {packagingCountUnit(item.quantityUnit)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{num(item.weightKg, 'kg')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!items.length && <p className="py-4 text-sm text-slate-600">이 요청에는 개별 화물 내역이 없습니다. 기존 화물 요약: {cargoTypeLabel(data.cargoType)} · {packagingLabel(data.cargoPackagingType)}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-sm">
        <p className="text-slate-600">최대 동시 적재량 <b className="font-semibold text-slate-900">{data.maxOnboardWeightKg != null ? num(data.maxOnboardWeightKg, 'kg') : '—'}</b></p>
        <p className="font-semibold">총 운송량 <span className="ml-2 text-base text-violet-700">{packagingQuantitySummary(items.length ? items : [{ quantity: data.cargoQuantity, quantityUnit: data.cargoPackagingType }])} · {num(data.cargoWeightKg, 'kg')}</span></p>
      </div>
    </Sheet>
  )
}

export function RequestConditionsCard({ data }) {
  const conditions = [
    ['필요 차량', `${vehicleLabel(data.requiredVehicleType)} ${num(data.requiredTonnage, '톤')}`],
    ['운송 온도', temperatureLabel(data.cargoTemperature)],
    ['혼적 허용', data.loadType === 'SHARED_ALLOWED' ? '허용' : data.loadType === 'EXCLUSIVE' ? '독차' : '—'],
    ['결제 방식', paymentLabel(data.paymentMethod)],
  ]
  const handling = [data.urgent && '긴급 운송', data.fragile && '파손 주의', data.nonStackable && '위로 쌓기 금지', data.keepDry && '습기 주의', data.requiresLift && '리프트 필요', data.requiresDriverLoading && '기사 상하차 필요'].filter(Boolean)
  return (
    <Sheet title="운송 조건" bodyClassName="px-5 py-4">
      <div className="mb-4"><CargoTag type={data.cargoType} temperature={data.cargoTemperature} fragile={data.fragile} size="sm" /></div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {conditions.map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{value}</dd></div>)}
      </dl>
      {handling.length > 0 && <p className="mt-4 text-sm text-slate-700">{handling.join(' · ')}</p>}
      <div className="mt-4 border-t border-slate-100 pt-3 text-sm"><p className="text-xs text-slate-500">요청 사항</p><p className="mt-1 whitespace-pre-wrap text-slate-700">{data.notes || '없음'}</p></div>
    </Sheet>
  )
}

/** 새로고침·직접 상세 진입에서도 서버가 반환한 묶음으로 전환합니다. 취소는 선택한 한 건에만 적용됩니다. */
export function RequestRecruitmentCard({ data }) {
  const members = data.groupRequests?.length ? data.groupRequests : [data]
  return (
    <Sheet title="모집 · 배차 현황" right={<span className="text-xs font-medium text-slate-600">전체 {members.length}대 · 확정 {data.confirmedVehicleCount ?? 0}대</span>} bodyClassName="px-5 py-4">
      <p className="text-sm font-medium text-slate-700">현재 요청 #{data.shipmentId} · 차량 1대분</p>
      <nav aria-label="같은 묶음의 차량별 요청" className="mt-3 grid grid-cols-2 gap-2">
        {members.map((member) => {
          const selected = member.shipmentId === data.shipmentId
          return <Link key={member.shipmentId} to={`/company/requests/${member.shipmentId}`} aria-current={selected ? 'page' : undefined}
            className={`flex flex-wrap items-center justify-between gap-1 rounded-lg border px-3 py-2 text-sm font-semibold ${selected ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'} ${FOCUS}`}>
            <span>#{member.shipmentId}</span><span className="text-xs">{selected ? '현재' : '보기'}</span>
            <span className="w-full text-xs font-normal">{num(member.cargoWeightKg, 'kg')} · {won(member.estimatedFare)}</span>
            {member.status === 'CANCELLED' && <ShipmentBadge status={member.status} />}
          </Link>
        })}
      </nav>
      {members.length > 1 && <p className="mt-3 text-xs text-slate-500">차량별로 배차·취소됩니다. 취소된 요청도 원래 모집 내역에 포함됩니다.</p>}
    </Sheet>
  )
}
