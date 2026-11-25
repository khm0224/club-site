import { useEffect, useId, useState } from 'react'
import { getAvailableCompanyVehicles, getCompanyVehicles } from '../../../api/companyVehicleApi'
import { errorMessage } from '../../../api/axios'
import { vehicleLabel } from '../../../utils/format'
import { matchesVehicleConditions } from '../../../utils/vehicleConditions'
import { FOCUS } from '../../common/ui'
import { EASE_COLOR, officeBtn } from '../office'
import Collapse, { Chevron } from '../detail/Collapse'
import { DEFER_VEHICLE, providedRowsError, setProvidedVehicle } from '../../../utils/providedVehicleSelection'
import { Key, Notice } from './formParts'
import { NOTE } from './formStyles'
import VehicleReturnSettings from './VehicleReturnSettings'

export default function ProvidedVehiclePicker({ count, plans, conditions, selectionKey, rows, needsConfirmation, selectionError, onChange, pickupAddress, onReturnChange, returnEstimates }) {
  const [vehicles, setVehicles] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  // 차량 선택 기준(안내 3줄) 접기 · 펴기 — 보이는 모양만, 선택 동작과는 무관
  const [showRules, setShowRules] = useState(false)
  const rulesId = useId()
  const conditionKey = JSON.stringify(conditions)
  useEffect(() => {
    if (!conditions.pickupAt || !plans?.length) return
    let alive = true
    const request = JSON.parse(conditionKey)
    Promise.all([getAvailableCompanyVehicles(request), getCompanyVehicles()]).then(([available, all]) => {
      if (!alive) return
      const allowed = new Set(available.data.map(v => v.id))
      setVehicles(all.data.filter(v => Number(v.tonnage) >= Number(request.requiredTonnage || 0)).map(v => {
        const reasons = []
        if (!allowed.has(v.id)) {
          if (v.verificationStatus !== 'APPROVED') reasons.push('미승인')
          if (v.status === 'MAINTENANCE') reasons.push('정비 중')
          if (v.status === 'INACTIVE') reasons.push('운행 중지')
          if (!matchesVehicleConditions(v, request)) reasons.push('온도·차종 또는 적재 조건 불일치')
          if (!reasons.length) reasons.push('일정 중복 또는 추가 조건 불충족')
        }
        return { ...v, selectable: allowed.has(v.id), reason: reasons.join(' · ') }
      }).sort((a, b) => Number(b.selectable) - Number(a.selectable) || Number(a.tonnage) - Number(b.tonnage)))
      setError('')
    })
      .catch(e => { if (alive) setError(errorMessage(e)) })
    return () => { alive = false }
  }, [conditionKey, conditions.pickupAt, plans?.length, retry])
  const publish = next => onChange({ key: selectionKey, rows: next, error: providedRowsError(next, plans, vehicles ?? []) })
  const select = (index, key, value) => publish(setProvidedVehicle(rows, index, key, value, vehicles ?? []))
  const style = 'mt-2 h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-[14px] focus:outline-indigo-600'
  // 단계 판 안이라 테두리 판 없이 위 구분선 + 제목. 계획별 설정 줄도 테두리 대신 구분선
  return <section aria-label="제공 차량 정보" className="mt-4 border-t border-gray-200 pt-4">
    <div className="flex justify-between gap-2"><h3 className="text-[15px] font-bold text-gray-900">제공 차량 정보</h3><span className="text-[14px] font-semibold text-gray-700">{count}대 제공</span></div>
    <p className={`mt-2 ${NOTE}`}>운송 계획별 차량 이용 방식과 제공 차량을 확인해 주세요.</p>
    <button type="button" aria-expanded={showRules} aria-controls={rulesId} onClick={() => setShowRules(v => !v)}
      className={`-ml-2 mt-1 inline-flex h-10 items-center gap-1 rounded-lg px-2 text-[14px] font-semibold text-gray-800 hover:bg-gray-100 ${EASE_COLOR} ${FOCUS}`}>
      차량 선택 기준 보기<Chevron open={showRules} />
    </button>
    <Collapse id={rulesId} open={showRules}>
      <div className="space-y-1 pb-1">
        <p className={NOTE}>체크하면 회사 차량 사용 필수, 해제하면 기사 선택 가능으로 등록돼요. 차량을 지정하면 등록 시 예약하고, 미지정이면 배차 시 지정해요.</p>
        <p className={NOTE}>요청한 {conditions.requiredTonnage}톤 이상 차량을 표시해요. 예를 들어 2.5톤 요청에 10톤 차량도 포함돼요. 미승인·정비·일정 중복 등으로 사용 불가한 차량은 사유와 함께 표시돼요.</p>
        <p className={NOTE}>상차 전후 최소 3시간과 하차·복귀 기한을 포함해 확인하며, 왕복 기한이 없으면 하루를 추가 예약해요.</p>
      </div>
    </Collapse>
    {needsConfirmation && <Notice tone="warn" role="status" className="mt-2" detail="사용 가능 여부를 확인한 뒤 아래에서 선택 내용을 다시 확인해 주세요.">조건이 바뀌어 기존 차량 선택을 유지했어요.</Notice>}
    {!plans?.length ? <Notice className="mt-4">화물·경로 조건을 입력해 견적을 먼저 조회해 주세요.</Notice>
      : !conditions.pickupAt ? <Notice className="mt-4"><Key>3단계 '언제'</Key>에서 상차 시각을 먼저 입력해 주세요.</Notice>
      : error ? <Notice tone="error" role="alert" className="mt-4" action={<button type="button" className={officeBtn('outline')} onClick={() => setRetry(n => n + 1)}>다시 조회</button>}>{error}</Notice>
      : vehicles === null ? <Notice icon="clock" className="mt-4">회사 차량 조회 중…</Notice>
      : !vehicles.length ? <Notice tone="warn" className="mt-4">요청한 <Key>{conditions.requiredTonnage}톤</Key> 이상인 회사 차량이 없어요.</Notice>
      : <>
      {/* 목록 전체에 대한 안내라 줄마다 되풀이하지 않고 한 번만 */}
      {!vehicles.some(v => v.selectable) && <Notice tone="warn" className="mt-3" detail="목록의 사유를 확인해 주세요.">중량 조건에 맞는 차량은 있지만 지금 고를 수 있는 차량이 없어요.</Notice>}
      <div className="mt-3 divide-y divide-gray-200 border-t border-gray-200">{rows.map((row, i) => <div key={i} className="py-4">
        <div className="mb-3 flex items-center gap-2"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-50 text-[14px] font-bold text-indigo-700">{i + 1}</span><h4 className="text-[14px] font-semibold text-gray-900">차량 이용 설정</h4></div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,0.85fr)]">
        <label className="block min-w-0 text-sm font-medium">운송 계획
          <select className={style} value={row.vehicleNumber} onChange={e => select(i, 'vehicleNumber', e.target.value)}><option value="">운송 계획 선택</option>{plans.map(p => <option key={p.vehicleNumber} value={p.vehicleNumber} disabled={rows.some((r, j) => j !== i && String(r.vehicleNumber) === String(p.vehicleNumber))}>{p.vehicleNumber}번 · {p.distanceKm}km · 최대 {p.maxOnboardKg}kg · {p.stopIndexes.length ? '경유 포함' : '직행'}</option>)}</select>
        </label>
        <label className="block min-w-0 text-sm font-medium">회사 차량
          <select className={style} value={row.deferVehicleSelection ? DEFER_VEHICLE : row.vehicleId ?? ''} onChange={e => select(i, 'vehicleId', e.target.value)}><option value="">회사 차량 선택</option><option value={DEFER_VEHICLE}>나중에 지정 (등록 시 차량 예약 안 함)</option>{vehicles.map(v => <option key={v.id} value={v.id} disabled={!v.selectable || rows.some((r, j) => j !== i && String(r.vehicleId) === String(v.id))}>{v.plate} · {vehicleLabel(v.type)} · {v.tonnage}t{v.reason ? ` · 선택 불가: ${v.reason}` : ''}</option>)}</select>
          {row.vehicleId && !vehicles.some(v => v.id === row.vehicleId) && <p className="mt-1 text-[14px] font-medium leading-5 text-rose-700">기존 선택 차량 {row.plate}은 현재 조건에 맞지 않아요. 다른 차량을 선택해 주세요.</p>}
        </label>
        <div className="min-w-0 text-sm">
          <p className="font-medium">차량 이용 조건</p>
          <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium">
            <input type="checkbox" checked={row.vehicleProvisionType !== 'OPTIONAL'} onChange={e => select(i, 'vehicleProvisionType', e.target.checked ? 'COMPANY_PROVIDED' : 'OPTIONAL')} className="h-4 w-4 shrink-0 accent-indigo-700" />
            회사 차량 사용 필수
          </label>
          <p className={`mt-1.5 ${NOTE}`}>{row.vehicleProvisionType === 'OPTIONAL' ? '기사가 본인 차량 또는 회사 차량을 선택할 수 있어요.' : '기사는 회사에서 제공한 차량을 사용해야 해요.'}</p>
        </div>
        </div>
        <VehicleReturnSettings value={row.returnSettings} pickupAddress={pickupAddress}
          estimate={returnEstimates?.[i]}
          originAddress={plans.find(plan => plan.vehicleNumber === row.vehicleNumber)?.addresses?.at(-1)}
          optional={row.vehicleProvisionType === 'OPTIONAL'} onChange={patch => onReturnChange(i, patch)} />
      </div>)}</div>
      </>}
    {selectionError && <Notice tone="error" role="alert" className="mt-3">{selectionError}</Notice>}
    {needsConfirmation && <button type="button" className={`${officeBtn('outline')} mt-3 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600`} disabled={!vehicles || !plans?.length || !!error} onClick={() => publish(rows)}>선택 내용 다시 확인</button>}
  </section>
}
