import { useEffect, useState } from 'react'
import { getAvailableCompanyVehicles } from '../../../api/companyVehicleApi'
import { errorMessage } from '../../../api/axios'
import { vehicleLabel } from '../../../utils/format'
import { Alert, Button } from '../../common/ui'

export default function ProvidedVehiclePicker({ count, plans, conditions, selectionKey, onChange }) {
  const [vehicles, setVehicles] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [rows, setRows] = useState(() => Array.from({ length: count }, () => ({ vehicleNumber: '', vehicleId: '' })))
  const conditionKey = JSON.stringify(conditions)
  useEffect(() => {
    if (!conditions.pickupAt || !plans?.length) return
    let alive = true
    getAvailableCompanyVehicles(JSON.parse(conditionKey)).then(r => { if (alive) { setVehicles(r.data); setError('') } })
      .catch(e => { if (alive) setError(errorMessage(e)) })
    return () => { alive = false }
  }, [conditionKey, conditions.pickupAt, plans?.length, retry])
  const select = (index, key, value) => {
    const next = rows.map((r, i) => i === index ? { ...r, [key]: value } : r)
    setRows(next)
    onChange({ key: selectionKey, rows: next.map(r => ({ vehicleNumber: Number(r.vehicleNumber), vehicleId: Number(r.vehicleId),
      plate: vehicles?.find(v => String(v.id) === String(r.vehicleId))?.plate })) })
  }
  const style = 'mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-indigo-600'
  return <section aria-label="제공 차량 정보" className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
    <div className="flex justify-between gap-2"><h3 className="text-sm font-semibold">제공 차량 정보</h3><span className="text-xs text-indigo-700">{count}대 제공</span></div>
    <p className="mt-2 text-xs leading-5 text-slate-600">운송 계획과 회사 차량을 연결해 주세요. 조건·견적 변경 시 재선택해야 하며 등록 성공 시 예약돼요.</p>
    <p className="mt-1 text-xs leading-5 text-slate-500">승인·운행 가능 차량만 표시해요. 상차 전후 최소 3시간과 하차·복귀 기한을 포함해 확인하며, 왕복 기한이 없으면 하루를 추가 예약해요.</p>
    {!plans?.length ? <p className="mt-4 text-sm">화물·경로 조건을 입력해 견적을 먼저 조회해 주세요.</p>
      : !conditions.pickupAt ? <p className="mt-4 text-sm">아래 운송 일정을 먼저 입력해 주세요.</p>
      : error ? <><Alert>{error}</Alert><Button type="button" variant="outline" onClick={() => setRetry(n => n + 1)}>다시 조회</Button></>
      : vehicles === null ? <p className="mt-4 text-sm">회사 차량 조회 중…</p>
      : !vehicles.length ? <p className="mt-4 text-sm text-amber-800">조건과 일정에 맞는 사용 가능 차량이 없어요. 제공 대수를 줄이거나 차량 상태를 확인해 주세요.</p>
      : <div className="mt-4 space-y-4">{rows.map((row, i) => <div key={i} className="rounded-lg border border-slate-200 bg-white p-3">
        <label className="block text-sm font-medium">제공 {i + 1} · 운송 계획
          <select className={style} value={row.vehicleNumber} onChange={e => select(i, 'vehicleNumber', e.target.value)}><option value="">운송 계획 선택</option>{plans.map(p => <option key={p.vehicleNumber} value={p.vehicleNumber} disabled={rows.some((r, j) => j !== i && String(r.vehicleNumber) === String(p.vehicleNumber))}>{p.vehicleNumber}번 · {p.distanceKm}km · 최대 {p.maxOnboardKg}kg · {p.stopIndexes.length ? '경유 포함' : '직행'}</option>)}</select>
        </label>
        <label className="mt-3 block text-sm font-medium">회사 차량
          <select className={style} value={row.vehicleId} onChange={e => select(i, 'vehicleId', e.target.value)}><option value="">회사 차량 선택</option>{vehicles.map(v => <option key={v.id} value={v.id} disabled={rows.some((r, j) => j !== i && String(r.vehicleId) === String(v.id))}>{v.plate} · {vehicleLabel(v.type)} · {v.tonnage}t</option>)}</select>
        </label>
      </div>)}</div>}
  </section>
}
