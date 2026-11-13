import { useCallback, useEffect, useState } from 'react'
import { arriveVisit, completeVisit, getVisits } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, FOCUS, Loading, MapLink } from '../common/ui'
import { dateTime, num, packagingLabel } from '../../utils/format'

/*
 * P4-5 기사 운행 화면: 지점 순서대로 (최초 상차지 → 경유지 → 최종 하차지)
 * - 지금 지점에만 [도착] → [완료] 버튼. 앞 지점이 끝나야 다음 지점이 열림 (서버도 같은 규칙)
 * - 완료할 때: 하차하는 지점이면 인수자 이름 필수, 화물 항목이 있으면 실제 수량 · 무게를 고칠 수 있음 (계획과 다르면 메모 필수)
 * - 최초 상차 완료 → 상차 완료(PICKED_UP), 최종 하차 완료 → 하차 완료(DELIVERED, 카드가 진행 중 목록에서 빠짐)
 * onChanged: 배차 상태가 바뀌었을 수 있으니 부모가 목록을 다시 불러옴
 */
export default function VisitPanel({ assignmentId, onChanged }) {
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await getVisits(assignmentId)
      setVisits(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [assignmentId])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  const doArrive = async (v) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await arriveVisit(assignmentId, v.executionId)
      setVisits(res.data)
    } catch (err) {
      setError(errorMessage(err))
      await load()
    } finally {
      setBusy(false)
    }
  }

  const doComplete = async (v, body) => {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      await completeVisit(assignmentId, v.executionId, body)
      await load()
      await onChanged?.()
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  if (!visits && !error) return <div className="mx-4 mt-5 sm:mx-6"><Loading /></div>

  return (
    <div className="mx-4 mt-5 sm:mx-6">
      <Alert live className="mb-3">{error}</Alert>
      {visits && visits.length === 0 && (
        <p className="rounded-lg border border-slate-200 p-4 text-[14px] text-slate-600">지점 정보를 불러오지 못했어요. 새로고침해 주세요.</p>
      )}
      <ol className="space-y-3" aria-label="운행 지점">
        {visits?.map((v) => (
          <VisitRow key={v.executionId} v={v} busy={busy} onArrive={() => doArrive(v)} onComplete={(body) => doComplete(v, body)} />
        ))}
      </ol>
    </div>
  )
}

function VisitRow({ v, busy, onArrive, onComplete }) {
  const done = v.completedAt != null
  const tone = done ? 'border-slate-200 bg-slate-50' : v.current ? 'border-indigo-300 bg-white ring-2 ring-indigo-100' : 'border-slate-200 bg-white'
  return (
    <li className={`rounded-lg border p-4 ${tone}`} aria-current={v.current ? 'step' : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-slate-500">
            {v.visitRoleLabel}{v.stopTypeLabel ? ` · ${v.stopTypeLabel}` : ''}
            {done && <span className="ml-2 text-emerald-700">완료 {dateTime(v.completedAt)}</span>}
            {!done && v.arrivedAt && <span className="ml-2 text-indigo-700">도착 {dateTime(v.arrivedAt)}</span>}
          </p>
          <p className="mt-0.5 text-[16px] font-bold text-slate-900">{v.address}{v.detailAddress ? ` ${v.detailAddress}` : ''}</p>
          <p className="mt-0.5 text-[13px] text-slate-600">
            예정 {dateTime(v.scheduledAt)} · {v.contactName}
            {v.contactPhone && <> · <a href={`tel:${v.contactPhone}`} className={`rounded font-semibold text-indigo-700 underline underline-offset-2 ${FOCUS}`}>{v.contactPhone}</a></>}
          </p>
          {v.planMemo && <p className="mt-0.5 text-[13px] text-slate-500">메모: {v.planMemo}</p>}
          {done && v.receiverName && <p className="mt-1 text-[13px] text-slate-700">인수자 <b className="font-semibold">{v.receiverName}</b>{v.memo ? ` · ${v.memo}` : ''}</p>}
        </div>
        {v.current && !done && <MapLink addr={v.address} />}
      </div>

      {v.cargo?.length > 0 && (
        <ul className="mt-2 space-y-1 text-[14px] text-slate-700">
          {v.cargo.map((c) => (
            <li key={`${c.cargoItemId}-${c.operationType}`}>
              <b className={c.operationType === 'LOAD' ? 'text-sky-700' : 'text-amber-700'}>{c.operationLabel}</b> {c.name} · 계획 {num(c.plannedQuantity)}{packagingLabel(c.quantityUnit)} {num(c.plannedWeightKg, 'kg')}
              {c.doneQuantity != null && <span className="text-slate-500"> → 실제 {num(c.doneQuantity)}{packagingLabel(c.quantityUnit)} {num(c.doneWeightKg, 'kg')}</span>}
            </li>
          ))}
        </ul>
      )}

      {v.current && !done && !v.arrivedAt && (
        <button type="button" disabled={busy} onClick={onArrive}
          className={`mt-3 flex h-12 w-full items-center justify-center rounded-lg bg-indigo-700 text-[17px] font-bold text-white hover:bg-indigo-800 disabled:opacity-60 ${FOCUS}`}>
          {busy ? '처리 중…' : '도착했어요'}
        </button>
      )}
      {v.current && !done && v.arrivedAt && <CompleteForm v={v} busy={busy} onComplete={onComplete} />}
    </li>
  )
}

/** 완료 입력: 인수자(하차 지점) · 실제 수량/무게(화물 항목이 있을 때) · 메모 */
function CompleteForm({ v, busy, onComplete }) {
  const [receiver, setReceiver] = useState('')
  const [memo, setMemo] = useState('')
  const [rows, setRows] = useState(() => (v.cargo ?? []).map((c) => ({ ...c, quantity: String(c.plannedQuantity), weightKg: String(c.plannedWeightKg) })))
  const [localError, setLocalError] = useState('')

  const changed = rows.some((r) => Number(r.quantity) !== Number(r.plannedQuantity) || Number(r.weightKg) !== Number(r.plannedWeightKg))
  const setRow = (i, key, value) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: value } : r)))

  const submit = async (e) => {
    e.preventDefault()
    if (v.receiverRequired && !receiver.trim()) { setLocalError('인수자 이름을 입력해 주세요.'); return }
    if (rows.some((r) => !(Number(r.quantity) > 0) || !(Number(r.weightKg) > 0))) { setLocalError('수량과 무게는 0보다 커야 해요.'); return }
    if (changed && !memo.trim()) { setLocalError('계획과 수량 · 무게가 다르면 메모를 남겨 주세요.'); return }
    setLocalError('')
    await onComplete({
      receiverName: receiver.trim() || null,
      memo: memo.trim() || null,
      operations: changed ? rows.map((r) => ({ cargoItemId: r.cargoItemId, operationType: r.operationType, weightKg: Number(r.weightKg), quantity: Number(r.quantity) })) : null,
    })
  }

  const label = v.visitRole === 'PICKUP' ? '상차 완료' : v.visitRole === 'RETURN' ? '복귀 완료' : v.visitRole === 'DELIVERY' ? '납품지 작업 완료' : '경유지 완료'
  const input = `h-10 w-full rounded-lg border border-slate-300 px-3 text-[15px] ${FOCUS}`
  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3">
      {v.receiverRequired && (
        <label className="block text-[14px] font-semibold text-slate-700">
          {v.visitRole === 'RETURN' ? '복귀 확인자 이름' : '인수자 이름'} <span className="text-rose-600">*</span>
          <input value={receiver} onChange={(e) => setReceiver(e.target.value)} maxLength={100} className={`mt-1 ${input}`} placeholder={v.visitRole === 'RETURN' ? '회수품 인수 또는 복귀를 확인한 분 이름' : '짐을 받은 분 이름'} />
        </label>
      )}
      {rows.length > 0 && (
        <fieldset>
          <legend className="text-[14px] font-semibold text-slate-700">실제 수량 · 무게 <span className="font-normal text-slate-500">(계획과 같으면 그대로 두세요)</span></legend>
          <div className="mt-1 space-y-2">
            {rows.map((r, i) => (
              <div key={`${r.cargoItemId}-${r.operationType}`} className="grid grid-cols-[minmax(0,1fr)_88px_100px] items-center gap-2 text-[14px]">
                <span className="truncate">{r.operationLabel} {r.name}</span>
                <input aria-label={`${r.name} 수량`} inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, 'quantity', e.target.value)} className={input} />
                <input aria-label={`${r.name} 무게(kg)`} inputMode="decimal" value={r.weightKg} onChange={(e) => setRow(i, 'weightKg', e.target.value)} className={input} />
              </div>
            ))}
          </div>
        </fieldset>
      )}
      <label className="block text-[14px] font-semibold text-slate-700">
        메모 {changed && <span className="text-rose-600">*</span>}
        <input value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={1000} className={`mt-1 ${input}`} placeholder={changed ? '계획과 다른 이유' : '남길 말 (선택)'} />
      </label>
      {localError && <p role="alert" className="text-[14px] font-semibold text-rose-700">{localError}</p>}
      <button type="submit" disabled={busy}
        className={`flex h-12 w-full items-center justify-center rounded-lg bg-indigo-700 text-[17px] font-bold text-white hover:bg-indigo-800 disabled:opacity-60 ${FOCUS}`}>
        {busy ? '처리 중…' : label}
      </button>
    </form>
  )
}
