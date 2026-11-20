import { useState } from 'react'
import { addRecurringException, deleteRecurringException, getRecurringExceptions } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Field, FOCUS, Input } from '../common/ui'
import { fullDate } from '../../utils/format'

/*
 * 정기 배송 규칙 하나의 날짜 예외 (P5-3) — 정기 배송 목록의 규칙 카드 아래에 펼침
 * 쉬기(SKIP) · 추가 운행(EXTRA) · 그날만 시각 · 대수 변경(OVERRIDE). 날짜당 1건
 * 이미 요청이 만들어진 날을 쉬는 날로 정하면 서버가 그날 요청을 모두 취소 (배차가 시작된 요청이 있으면 막고 사유를 알려 줌)
 * 이미 반영된 예외(applied)는 지울 수 없음. 서버 문구(400 · 409)는 폼 아래에 그대로
 * 데이터: getRecurringExceptions(id) / addRecurringException(id, body) / deleteRecurringException(id, exceptionId)
 */
const TYPES = [
  { value: 'SKIP', label: '쉬기', hint: '그날은 요청을 만들지 않아요. 이미 만든 날이면 그날 요청을 모두 취소해요.' },
  { value: 'EXTRA', label: '추가 운행', hint: '반복 요일이 아닌 날에 한 번 더 운행해요. 시각 · 대수를 안 정하면 규칙대로예요.' },
  { value: 'OVERRIDE', label: '시각 · 대수 변경', hint: '반복 요일인 그날만 상차 시각이나 대수를 바꿔요. 아직 요청이 만들어지지 않은 날만 가능해요.' },
]
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
const dayText = (d) => `${fullDate(d)} (${WEEKDAY[new Date(`${d}T00:00:00`).getDay()]})`
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const EMPTY = { date: '', type: 'SKIP', time: '', count: '', reason: '' }

/** 예외 한 건을 한 줄로: 쉬는 날 / 추가 운행 14:00 · 2대 / 시각 · 대수 변경 07:30 */
function summary(e) {
  if (e.exceptionType === 'SKIP') return '쉬는 날'
  const parts = [e.pickupTime && e.pickupTime.slice(0, 5), e.vehicleCount && `${e.vehicleCount}대`].filter(Boolean)
  return `${e.exceptionTypeLabel}${parts.length ? ` · ${parts.join(' · ')}` : ''}`
}

export default function RecurringExceptions({ rule }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try { setItems((await getRecurringExceptions(rule.recurringId)).data ?? []) } catch (err) { setError(errorMessage(err)) }
  }
  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && items === null) load()
  }
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setError('') }

  const onAdd = async (e) => {
    e.preventDefault()
    setBusy(true)
    setNotice('')
    try {
      const res = await addRecurringException(rule.recurringId, {
        serviceDate: form.date,
        exceptionType: form.type,
        pickupTime: form.type === 'SKIP' || !form.time ? null : form.time,
        vehicleCount: form.type === 'SKIP' || form.count === '' ? null : Number(form.count),
        reason: form.reason.trim() || null,
      })
      setNotice(res.data?.applied ? '그날 이미 만들어진 요청을 모두 취소했어요.' : (res?.message ?? '날짜 예외를 정했어요.'))
      setForm(EMPTY)
      await load()
    } catch (err) {
      setError(errorMessage(err))
    } finally { setBusy(false) }
  }

  const onDelete = async (item) => {
    setError('')
    setNotice('')
    try { await deleteRecurringException(rule.recurringId, item.exceptionId); setNotice('예외를 지웠어요.'); await load() } catch (err) { setError(errorMessage(err)) }
  }

  const type = TYPES.find((t) => t.value === form.type)
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <button type="button" onClick={toggle} aria-expanded={open} className={`inline-flex items-center gap-1.5 rounded text-[14px] font-semibold text-slate-700 hover:text-slate-900 ${FOCUS}`}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={open ? 'rotate-90 transition-transform' : 'transition-transform'}><path d="M9 6l6 6-6 6" /></svg>
        날짜 예외{items ? ` (${items.length})` : ''}
      </button>

      {open && (
        <div className="mt-3 space-y-4">
          <div aria-live="polite" className="space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

          {items === null ? <p className="text-[14px] text-slate-500">불러오는 중…</p> : items.length === 0 ? (
            <p className="text-[14px] text-slate-500">정해 둔 예외가 없어요. 쉬는 날이나 추가 운행이 있으면 아래에서 정해요.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {items.map((it) => (
                <li key={it.exceptionId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0 text-[14px]">
                    <b className="font-semibold tabular-nums text-slate-900">{dayText(it.serviceDate)}</b>
                    <span className="ml-2 text-slate-700">{summary(it)}</span>
                    {it.reason && <span className="ml-2 text-slate-500">· {it.reason}</span>}
                    {it.applied && <span className="ml-2 text-[12.5px] font-semibold text-slate-500">요청에 반영됨</span>}
                  </div>
                  {!it.applied && <button type="button" onClick={() => onDelete(it)} className={`rounded px-2 py-1 text-[13px] font-semibold text-rose-700 hover:underline ${FOCUS}`}>지우기</button>}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={onAdd} className="space-y-4 rounded-lg bg-slate-50 px-4 py-4">
            <fieldset>
              <legend className="text-sm font-medium text-slate-700">예외 종류</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {TYPES.map((t) => (
                  <button key={t.value} type="button" aria-pressed={form.type === t.value} onClick={() => set({ type: t.value })}
                    className={`h-11 rounded-lg text-[14px] font-semibold ${FOCUS} ${form.type === t.value ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[13px] text-slate-500">{type.hint}</p>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="날짜" required>
                <Input name="exDate" type="date" min={ymd(new Date())} value={form.date} onChange={(e) => set({ date: e.target.value })} required />
              </Field>
              {form.type !== 'SKIP' && (
                <>
                  <Field label="상차 시각" hint={form.type === 'EXTRA' ? '비우면 규칙 시각' : '시각 · 대수 중 하나는 필수'}>
                    <Input name="exTime" type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} />
                  </Field>
                  <Field label="차량 대수" hint="비우면 규칙 대수">
                    <Input name="exCount" type="number" min="1" max="10" value={form.count} onChange={(e) => set({ count: e.target.value })} className="tabular-nums" />
                  </Field>
                </>
              )}
            </div>
            <Field label="사유 (선택)">
              <Input name="exReason" value={form.reason} maxLength={500} onChange={(e) => set({ reason: e.target.value })} placeholder="예) 설 연휴" />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" className="h-10 px-5" busy={busy}>{busy ? '정하는 중…' : '예외 정하기'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
