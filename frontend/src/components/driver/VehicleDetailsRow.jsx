import { useState } from 'react'
import { updateVehicleDetails } from '../../api/vehicleApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button } from '../common/ui'
import VehicleDetailFields from './VehicleDetailFields'
import { detailsBody, detailsFrom, sizeText } from './vehicleDetails'

/*
 * 차량 한 대의 리프트 · 적재함 크기 한 줄 + [수정] (P3-7). 차종 · 톤수 · 번호는 기관 확인을 거친 값이라 여기서 못 바꿈
 * 저장하면 onSaved() 로 목록을 다시 불러옴. 실패 사유는 서버 문구 그대로 이 줄 아래에
 */
export default function VehicleDetailsRow({ vehicle, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(() => detailsFrom(vehicle))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const open = () => { setForm(detailsFrom(vehicle)); setError(''); setEditing(true) }
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await updateVehicleDetails(vehicle.vehicleId, detailsBody(form))
      await onSaved()
      setEditing(false)
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  if (!editing) {
    const size = sizeText(vehicle)
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-slate-600">
        <span>리프트 <b className={`font-semibold ${vehicle.hasLift ? 'text-slate-900' : 'text-slate-500'}`}>{vehicle.hasLift ? '있음' : '없음'}</b></span>
        <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
        <span>적재함 <b className={`font-semibold tabular-nums ${size ? 'text-slate-900' : 'text-slate-500'}`}>{size ?? '크기 미입력'}</b></span>
        <button type="button" onClick={open} className="ml-auto rounded px-2 py-1 text-[13px] font-semibold text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">수정</button>
      </div>
    )
  }

  return (
    <form onSubmit={save} className="mt-3 space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-4">
      <VehicleDetailFields value={form} onChange={setForm} />
      <div aria-live="polite"><Alert>{error}</Alert></div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setEditing(false)} disabled={busy}>취소</Button>
        <Button type="submit" className="h-10 px-5" busy={busy}>{busy ? '저장 중…' : '저장'}</Button>
      </div>
    </form>
  )
}
