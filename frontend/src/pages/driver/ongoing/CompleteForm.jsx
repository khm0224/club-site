import { useId, useState } from 'react'
import { FOCUS } from '../../../components/common/ui'
import { cargoLine } from './trip'

/*
 * 지점 완료 입력 (도착한 뒤). 검사 규칙은 components/driver/VisitPanel.jsx CompleteForm 그대로:
 *   인수자 이름 필수(receiverRequired) · 수량 · 무게는 0보다 큼 · 계획과 다르면 메모 필수
 * 보내기 버튼은 이 폼 밖(카드의 큰 버튼, form 속성으로 이어 짐) → 단계가 바뀌어도 같은 버튼, 포커스가 그대로
 * 계획 줄은 늘 보이고, 수량 · 무게 · 메모는 [수량 · 무게가 계획과 달라요 ▾] 안
 * onInvalid(문구): 검사 실패 문구를 큰 버튼 아래 오류 칸에 (통과하면 '')
 * final: 마지막 완료(편도 하차 · 왕복 복귀) → 버튼 위 "되돌릴 수 없어요" 한 줄
 */
const INPUT = `h-12 w-full rounded-none border-2 border-neutral-900 bg-white text-[18px] font-bold text-neutral-900 placeholder:font-semibold placeholder:text-neutral-500 ${FOCUS}`
const LABEL = 'block text-[17px] font-extrabold leading-6 text-neutral-900'
// 펼치기 버튼: trip-row BTN_SECONDARY 와 같은 모양 (48px · 검은 2px 테두리 · 16px 800), 글자는 왼쪽 · 화살표는 오른쪽
const TOGGLE = `flex h-12 w-full items-center justify-between gap-2 rounded-none border-2 border-neutral-900 bg-white px-4 text-[16px] font-extrabold leading-6 text-neutral-900 transition-colors hover:bg-neutral-100 motion-reduce:transition-none ${FOCUS}`

export default function CompleteForm({ id, v, final, onSubmit, onInvalid }) {
  const [receiver, setReceiver] = useState('')
  const [memo, setMemo] = useState('')
  const [rows, setRows] = useState(() => (v.cargo ?? []).map((c) => ({ ...c, quantity: String(c.plannedQuantity), weightKg: String(c.plannedWeightKg) })))
  const [open, setOpen] = useState(false)
  const fixId = useId()

  const changed = rows.some((r) => Number(r.quantity) !== Number(r.plannedQuantity) || Number(r.weightKg) !== Number(r.plannedWeightKg))
  const setRow = (i, key, value) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: value } : r)))

  const submit = (e) => {
    e.preventDefault()
    if (v.receiverRequired && !receiver.trim()) { onInvalid('인수자 이름을 입력해 주세요.'); return }
    if (rows.some((r) => !(Number(r.quantity) > 0) || !(Number(r.weightKg) > 0))) { setOpen(true); onInvalid('수량과 무게는 0보다 커야 해요.'); return }
    if (changed && !memo.trim()) { setOpen(true); onInvalid('계획과 수량 · 무게가 다르면 메모를 남겨 주세요.'); return }
    onInvalid('')
    onSubmit({
      receiverName: receiver.trim() || null,
      memo: memo.trim() || null,
      operations: changed ? rows.map((r) => ({ cargoItemId: r.cargoItemId, operationType: r.operationType, weightKg: Number(r.weightKg), quantity: Number(r.quantity) })) : null,
    })
  }

  const ret = v.visitRole === 'RETURN'
  return (
    <form id={id} onSubmit={submit} noValidate className="mt-3.5">
      {v.cargo?.length > 0 && (
        <p className="border border-neutral-300 bg-neutral-100 px-3 py-2.5 text-[16px] font-bold leading-6 text-neutral-800">
          계획: <b className="font-black text-neutral-900">{v.cargo.map(cargoLine).join(', ')}</b>
        </p>
      )}
      {v.receiverRequired && (
        <label className="mt-3 block">
          <span className={LABEL}>
            {ret ? '복귀 확인자 이름' : '인수자 이름'} <span aria-hidden="true" className="text-red-700">*</span><span className="sr-only">(꼭 입력)</span>
          </span>
          <input value={receiver} onChange={(e) => setReceiver(e.target.value)} maxLength={100} autoComplete="off" className={`${INPUT} mt-1.5 px-3`}
            placeholder={ret ? '복귀를 확인한 분 이름' : '짐을 받은 분 이름'} />
        </label>
      )}
      <button type="button" aria-expanded={open} aria-controls={fixId} onClick={() => setOpen((o) => !o)}
        className={`${TOGGLE} mt-3`}>
        <span>{rows.length > 0 ? '수량 · 무게가 계획과 달라요' : '메모 남기기'}</span>
        <span aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>
      <div id={fixId} hidden={!open} className="mt-2 border border-neutral-300 p-3">
        {rows.length > 0 && (
          <fieldset>
            <legend className="sr-only">실제 수량 · 무게</legend>
            <div aria-hidden="true" className="mb-1 grid grid-cols-[minmax(0,1fr)_76px_96px] gap-2 text-[15px] font-bold text-neutral-600 sm:grid-cols-[minmax(0,1fr)_88px_112px]">
              <span>화물</span><span>수량</span><span>무게(kg)</span>
            </div>
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div key={`${r.cargoItemId}-${r.operationType}`} className="grid grid-cols-[minmax(0,1fr)_76px_96px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_88px_112px]">
                  <span className="break-words text-[16px] font-extrabold leading-6 text-neutral-900">{r.operationLabel} {r.name}</span>
                  <input aria-label={`${r.name} 수량`} inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, 'quantity', e.target.value)} className={`${INPUT} px-2 text-right tabular-nums`} />
                  <input aria-label={`${r.name} 무게(kg)`} inputMode="decimal" value={r.weightKg} onChange={(e) => setRow(i, 'weightKg', e.target.value)} className={`${INPUT} px-2 text-right tabular-nums`} />
                </div>
              ))}
            </div>
          </fieldset>
        )}
        <label className={`block ${rows.length > 0 ? 'mt-3' : ''}`}>
          <span className={LABEL}>
            메모{changed && <> <span aria-hidden="true" className="text-red-700">*</span><span className="sr-only">(수량 · 무게를 바꾸면 꼭 입력)</span></>}
          </span>
          <input value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={1000} autoComplete="off" className={`${INPUT} mt-1.5 px-3`}
            placeholder={changed ? '계획과 다른 이유' : '남길 말 (선택)'} />
        </label>
      </div>
      {final && <p className="mt-3.5 text-[16px] font-extrabold leading-6 text-neutral-800">누르면 진행 중에서 빠지고 되돌릴 수 없어요.</p>}
    </form>
  )
}
