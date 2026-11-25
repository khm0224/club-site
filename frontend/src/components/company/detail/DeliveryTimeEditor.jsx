import { useState } from 'react'
import { updateDeliveryTime } from '../../../api/requestApi'
import { errorMessage } from '../../../api/axios'
import { officeBtn } from '../office'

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
  return <div className="mb-3 rounded-lg border border-indigo-100 bg-indigo-50/50 px-3 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[14px] text-gray-700">예상 하차 {data.deliveryAt?.replace('T', ' ').slice(0, 16) || '미정'}{source && <span className="ml-2 text-indigo-700">{source === 'AUTO' ? '자동 계산' : '직접 지정'}</span>}</p>
      {['REQUESTED', 'ASSIGNED', 'PICKED_UP'].includes(data.status) && !editing && <button type="button" className={officeBtn('outline')} onClick={() => { setValue(data.deliveryAt?.slice(0, 16) || ''); setError(''); setEditing(true) }}>시간 수정</button>}
    </div>
    {editing && <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); save(false) }}>
      <input aria-label="예상 하차 시각" type="datetime-local" required min={(data.deliveryEstimate?.automaticDeliveryAt || data.pickupAt)?.slice(0, 16)} max={data.deliveryDueAt?.slice(0, 16)} value={value} onChange={e => setValue(e.target.value)} disabled={busy} className="min-h-10 rounded-md border border-gray-300 bg-white px-2 text-[14px]" />
      <button type="submit" disabled={busy} className={officeBtn('primary')}>저장</button>
      {data.deliveryEstimate?.automaticDeliveryAt && <button type="button" disabled={busy} className={officeBtn('outline')} onClick={() => save(true)}>자동 계산값 사용</button>}
      <button type="button" disabled={busy} className={officeBtn('outline')} onClick={() => { setEditing(false); setError('') }}>취소</button>
    </form>}
    {error && <p role="alert" className="mt-2 text-[14px] text-red-700">{error}</p>}
  </div>
}
