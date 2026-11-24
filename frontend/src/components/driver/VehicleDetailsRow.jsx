import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { updateVehicleDetails } from '../../api/vehicleApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button } from '../common/ui'
import VehicleDetailFields from './VehicleDetailFields'
import { detailsBody, detailsFrom, sizeText } from './vehicleDetails'

/*
 * 차량 한 대의 리프트 · 적재함 크기 한 줄 + [수정] (P3-7). 차종 · 톤수 · 번호는 기관 확인을 거친 값이라 여기서 못 바꿈
 * 저장하면 onSaved() 로 목록을 다시 불러옴. 실패 사유는 서버 문구 그대로 이 줄 아래에
 * 포커스: [수정] → 열린 칸의 첫 칸(리프트), 닫히면(취소 · 저장) [수정] 버튼으로 (누른 버튼이 사라져 포커스가 body 로 빠지지 않게)
 */
// tone="console"(기사 차량 목록): 모양만 — 글자 16px · [수정] 48px 밑줄 글자 버튼 · 고치는 판 1px 검정 네모 · [취소][저장] 48px. 기본은 그대로
export default function VehicleDetailsRow({ vehicle, onSaved, tone }) {
  const con = tone === 'console'
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(() => detailsFrom(vehicle))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const formRef = useRef(null)
  const editRef = useRef(null)
  const open = () => {
    flushSync(() => { setForm(detailsFrom(vehicle)); setError(''); setEditing(true) })
    formRef.current?.elements.namedItem('hasLift')?.focus()
  }
  const close = () => {
    flushSync(() => setEditing(false))
    editRef.current?.focus()
  }
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await updateVehicleDetails(vehicle.vehicleId, detailsBody(form))
      await onSaved()
      close()
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  if (!editing) {
    const size = sizeText(vehicle)
    if (con) {
      return (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 text-[16px] font-semibold leading-6 text-neutral-700">
          <span>리프트 <b className={`font-extrabold ${vehicle.hasLift ? 'text-neutral-900' : 'text-neutral-600'}`}>{vehicle.hasLift ? '있음' : '없음'}</b></span>
          <span className="h-4 w-px bg-neutral-300" aria-hidden="true" />
          <span>적재함 <b className={`font-extrabold tabular-nums ${size ? 'text-neutral-900' : 'text-neutral-600'}`}>{size ?? '크기 미입력'}</b></span>
          <Button ref={editRef} tone="console" variant="ghost" onClick={open} className="ml-auto">수정</Button>
        </div>
      )
    }
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-gray-600">
        <span>리프트 <b className={`ml-1 font-bold ${vehicle.hasLift ? 'text-gray-900' : 'text-gray-600'}`}>{vehicle.hasLift ? '있음' : '없음'}</b></span>
        <span className="h-4 w-px bg-gray-200" aria-hidden="true" />
        <span>적재함 <b className={`ml-1 font-bold tabular-nums ${size ? 'text-gray-900' : 'text-gray-600'}`}>{size ?? '크기 미입력'}</b></span>
        <button ref={editRef} type="button" onClick={open} aria-label="리프트 · 적재함 크기 수정" className="ml-auto inline-flex h-10 items-center rounded-lg border border-gray-300 bg-white px-3.5 text-[14px] font-semibold text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 motion-reduce:transition-none">수정</button>
      </div>
    )
  }

  if (con) {
    return (
      <form ref={formRef} onSubmit={save} className="mt-3 space-y-4 border-l-4 border-neutral-900 py-2 pl-4">
        <VehicleDetailFields tone="console" value={form} onChange={setForm} />
        <div aria-live="polite"><Alert tone="console">{error}</Alert></div>
        <div className="flex justify-end gap-2 max-sm:[&>button]:flex-1">
          <Button tone="console" type="button" variant="outline" onClick={close} disabled={busy}>취소</Button>
          <Button tone="console" type="submit" busy={busy}>{busy ? '저장 중…' : '저장'}</Button>
        </div>
      </form>
    )
  }
  return (
    <form ref={formRef} onSubmit={save} className="mt-3 space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-4">
      <VehicleDetailFields value={form} onChange={setForm} />
      <div aria-live="polite"><Alert>{error}</Alert></div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="h-10 px-4" onClick={close} disabled={busy}>취소</Button>
        <Button type="submit" className="h-10 px-5" busy={busy}>{busy ? '저장 중…' : '저장'}</Button>
      </div>
    </form>
  )
}
