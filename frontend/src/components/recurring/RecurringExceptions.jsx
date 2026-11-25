import { useId, useState } from 'react'
import { addRecurringException, deleteRecurringException, getRecurringExceptions } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Field, FOCUS, FOCUS_IN, Input } from '../common/ui'
import { NeutralChip, Notice, OfficeIcon } from '../company/OfficeParts'
import { officeBtn } from '../company/office'
import { fullDate } from '../../utils/format'

/*
 * 정기 배송 규칙 하나의 날짜 예외 (P5-3) — 정기 배송 목록(화주 사무용)의 규칙 줄 아래에 펼침. 이 화면만 씀
 * 쉬기(SKIP) · 추가 운행(EXTRA) · 그날만 시각 · 대수 변경(OVERRIDE). 날짜당 1건
 * 이미 요청이 만들어진 날을 쉬는 날로 정하면 서버가 그날 요청을 모두 취소 (배차가 시작된 요청이 있으면 막고 사유를 알려 줌)
 * 이미 반영된 예외(applied)는 지울 수 없음. 서버 문구(400 · 409)는 펼친 칸 위에 그대로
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
const TOGGLE = `h-10 rounded-lg border px-2 text-[14px] font-semibold transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none ${FOCUS}`
const TOGGLE_ON = 'border-indigo-700 bg-indigo-700 text-white'
const TOGGLE_OFF = 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'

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
  const panelId = useId()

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
    if (busy) return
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
    <div className="border-t border-gray-100">
      {/* 줄 전체가 펼침 단추 (카드 폭 · 48px). 화살표 · 글자는 카드 본문 왼쪽(24px)에 맞추고 세로 가운데 */}
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls={open ? panelId : undefined}
        className={`flex min-h-12 w-full items-center gap-1.5 pl-6 pr-5 text-left text-[14px] font-semibold leading-5 text-gray-700 transition-colors duration-(--co-d1) hover:bg-gray-50 hover:text-gray-900 motion-reduce:transition-none ${FOCUS_IN}`}>
        <OfficeIcon name="right" size={16} className={`transition-[rotate] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
        <span>날짜 예외{items && <span className="tabular-nums">&nbsp;{items.length}건</span>}</span>
      </button>
      <div className="pl-6 pr-5">

      {open && (
        <div id={panelId} className="mb-4">
          <div aria-live="polite">
            {(error || notice) && (
              <div className="mb-4 space-y-2">
                {error && <Notice tone="error">{error}</Notice>}
                {notice && <Notice>{notice}</Notice>}
              </div>
            )}
          </div>

          {items === null ? <p className="mb-4 text-[15px] leading-6 text-gray-700">불러오는 중…</p> : items.length === 0 ? (
            <p className="mb-4 text-[15px] leading-6 text-gray-700">정해 둔 예외가 없어요. 쉬는 날이나 추가 운행이 있으면 아래에서 정해요.</p>
          ) : (
            <ul className="mb-4 divide-y divide-gray-100 border-y border-gray-100">
              {items.map((it) => (
                <li key={it.exceptionId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-6">
                    <b className="font-semibold tabular-nums text-gray-900">{dayText(it.serviceDate)}</b>
                    <span className="text-gray-800">{summary(it)}</span>
                    {it.reason && <span className="text-gray-700">· {it.reason}</span>}
                    {it.applied && <NeutralChip>요청에 반영됨</NeutralChip>}
                  </p>
                  {!it.applied && (
                    <button type="button" onClick={() => onDelete(it)} className={`inline-flex min-h-10 items-center rounded-md px-2.5 text-[14px] font-semibold text-red-700 hover:bg-red-50 ${FOCUS}`}>
                      지우기<span className="sr-only"> {dayText(it.serviceDate)}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={onAdd} className="space-y-4 rounded-lg bg-gray-50 px-4 py-4">
            <fieldset>
              <legend className="text-[14px] font-medium text-gray-700">예외 종류</legend>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {TYPES.map((t) => (
                  <button key={t.value} type="button" aria-pressed={form.type === t.value} onClick={() => set({ type: t.value })}
                    className={`${TOGGLE} ${form.type === t.value ? TOGGLE_ON : TOGGLE_OFF}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[15px] leading-6 text-gray-700">{type.hint}</p>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field skin="office" label="날짜" required>
                <Input name="exDate" type="date" min={ymd(new Date())} value={form.date} onChange={(e) => set({ date: e.target.value })} required />
              </Field>
              {form.type !== 'SKIP' && (
                <>
                  <Field skin="office" label="상차 시각" hint={form.type === 'EXTRA' ? '비우면 규칙 시각' : '시각 · 대수 중 하나는 필수'}>
                    <Input name="exTime" type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} />
                  </Field>
                  <Field skin="office" label="차량 대수" hint="비우면 규칙 대수">
                    <Input name="exCount" type="number" min="1" max="10" value={form.count} onChange={(e) => set({ count: e.target.value })} className="tabular-nums" />
                  </Field>
                </>
              )}
            </div>
            <Field skin="office" label="사유 (선택)">
              <Input name="exReason" value={form.reason} maxLength={500} onChange={(e) => set({ reason: e.target.value })} placeholder="예) 설 연휴" />
            </Field>
            <div className="flex justify-end">
              <button type="submit" aria-busy={busy || undefined} className={officeBtn('primary')}>{busy ? '정하는 중…' : '예외 정하기'}</button>
            </div>
          </form>
        </div>
      )}
      </div>
    </div>
  )
}
