import { useState } from 'react'
import { updateDeliveryTime } from '../../../api/requestApi'
import { errorMessage } from '../../../api/axios'
import { Input } from '../../common/ui'
import { officeBtn } from '../office'
import { Notice, TimeSourceTag } from '../OfficeParts'

/*
 * 요청 상세 ③ 경로 판 맨 위: 예상 하차 시각 한 줄 + [시간 수정] (배차 대기 · 배차됨 · 운송 중일 때만)
 * 고치는 중이면 같은 칸 아래에 시각 칸 + [저장] [자동 계산값 사용] [취소]
 */
const BTN_OFF = 'disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none'

export default function DeliveryTimeEditor({ data, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const source = data.deliveryEstimate?.source
  async function save(automatic) {
    if (!automatic && !value) { setError('예상 하차 시각을 입력해 주세요.'); return }
    setBusy(true); setError('')
    try {
      await updateDeliveryTime(data.shipmentId, automatic ? null : value)
      setEditing(false)
      await onSaved?.()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }
  return <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p className="text-[14px] text-gray-700">
        <span className="font-medium">예상 하차</span>
        <b className="ml-2 text-[15px] font-semibold tabular-nums text-gray-900">{data.deliveryAt?.replace('T', ' ').slice(0, 16) || '미정'}</b>
        {source && <TimeSourceTag>{source === 'AUTO' ? '자동 계산' : '직접 지정'}</TimeSourceTag>}
      </p>
      {['REQUESTED', 'ASSIGNED', 'PICKED_UP'].includes(data.status) && !editing && <button type="button" className={officeBtn('outline')} onClick={() => { setValue(data.deliveryAt?.slice(0, 16) || ''); setError(''); setEditing(true) }}>시간 수정</button>}
    </div>
    {editing && <form className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3" onSubmit={e => { e.preventDefault(); save(false) }}>
      <Input aria-label="예상 하차 시각" type="datetime-local" required min={(data.deliveryEstimate?.automaticDeliveryAt || data.pickupAt)?.slice(0, 16)} max={data.deliveryDueAt?.slice(0, 16)} value={value} onChange={e => setValue(e.target.value)} disabled={busy}
        aria-invalid={error ? true : undefined} className="h-10 w-auto min-w-0 flex-1 basis-56 tabular-nums" />
      <button type="submit" disabled={busy} aria-busy={busy || undefined} className={`${officeBtn('primary')} ${BTN_OFF}`}>저장</button>
      {data.deliveryEstimate?.automaticDeliveryAt && <button type="button" disabled={busy} className={`${officeBtn('outline')} ${BTN_OFF}`} onClick={() => save(true)}>자동 계산값 사용</button>}
      <button type="button" disabled={busy} className={`${officeBtn('outline')} ${BTN_OFF}`} onClick={() => { setEditing(false); setError('') }}>취소</button>
    </form>}
    {error && <Notice tone="error" role="alert" className="mt-2">{error}</Notice>}
  </div>
}
