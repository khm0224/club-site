import { useCallback, useEffect, useState } from 'react'
import { confirmRequest, getRequestVisits } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Sheet } from '../common/ui'
import { dateTime, num, packagingLabel } from '../../utils/format'

/*
 * P4-5 화주 상세: 지점별 진행 (도착 · 완료 시각 · 인수자 · 실제 상하차 양)
 * 하차 완료(DELIVERED) 뒤에는 [완료 확인] → 배차 · 요청 둘 다 COMPLETED
 * 출발 전(지점 행 없음)이면 아무것도 그리지 않음. 단 하차 완료(DELIVERED)면 지점 행이 없어도 [완료 확인] 은 보임
 * (시드 · 예전 데이터처럼 지점 기록이 없는 운송도 화주가 끝낼 수 있게 — 서버의 완료 확인은 지점 기록과 무관)
 * status: 요청 상태 (부모가 30초마다 다시 불러오면 여기도 다시 불러옴)
 */
export default function TripProgressCard({ shipmentId, status, onChanged }) {
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await getRequestVisits(shipmentId)
      setVisits(Array.isArray(res.data) ? res.data : [])
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [shipmentId])

  useEffect(() => { Promise.resolve().then(load) }, [load, status])

  const onConfirm = async () => {
    setBusy(true)
    setError('')
    try {
      await confirmRequest(shipmentId)
      await onChanged?.()
      await load()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const hasVisits = Array.isArray(visits) && visits.length > 0
  const canConfirm = status === 'DELIVERED'
  if (!hasVisits && !canConfirm) return error ? <Alert live>{error}</Alert> : null

  return (
    <Sheet title="운행 진행" bodyClassName="px-5 py-4">
      <Alert live className="mb-3">{error}</Alert>
      {hasVisits && (
      <ol className="space-y-3">
        {visits.map((v) => (
          <li key={v.executionId} className="border-l-2 pl-3 text-[14px] text-slate-700" style={{ borderColor: v.completedAt ? '#059669' : v.current ? '#4f46e5' : '#cbd5e1' }}>
            <p className="font-semibold text-slate-900">{v.visitRoleLabel}{v.stopTypeLabel ? ` · ${v.stopTypeLabel}` : ''}</p>
            <p className="text-slate-600">{v.address}</p>
            <p className="text-[13px] text-slate-500">
              {v.completedAt ? `완료 ${dateTime(v.completedAt)}` : v.arrivedAt ? `도착 ${dateTime(v.arrivedAt)} · 작업 중` : v.current ? '가는 중' : '대기'}
              {v.receiverName && ` · 인수자 ${v.receiverName}`}
            </p>
            {v.cargo?.filter((c) => c.doneQuantity != null).map((c) => (
              <p key={`${c.cargoItemId}-${c.operationType}`} className="text-[13px] text-slate-500">
                {c.operationLabel} {c.name} {num(c.doneQuantity)}{packagingLabel(c.quantityUnit)} {num(c.doneWeightKg, 'kg')}
                {(c.doneQuantity !== c.plannedQuantity || Number(c.doneWeightKg) !== Number(c.plannedWeightKg)) && <span className="text-amber-700"> (계획 {num(c.plannedQuantity)}{packagingLabel(c.quantityUnit)})</span>}
              </p>
            ))}
            {v.memo && <p className="text-[13px] text-slate-500">메모: {v.memo}</p>}
          </li>
        ))}
      </ol>
      )}
      {canConfirm && (
        <div className={`${hasVisits ? 'mt-4 ' : ''}rounded-lg bg-indigo-50 p-3`}>
          <p className="text-[14px] text-indigo-950">하차가 끝났어요. 짐을 잘 받았는지 확인하고 완료해 주세요.</p>
          <Button className="mt-2 w-full" busy={busy} onClick={onConfirm}>{busy ? '처리 중…' : '완료 확인'}</Button>
        </div>
      )}
    </Sheet>
  )
}
