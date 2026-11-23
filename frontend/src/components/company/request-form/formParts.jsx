import { FOCUS } from '../../common/ui'
import { EASE_COLOR } from '../office'
import { NOTE } from './formStyles'

// Notice · Key 는 화주 회사 화면(회사 정보 · 소속 기사 · 회사 차량)도 같이 써서 OfficeParts 로 옮김. 여기 import 는 그대로 되게 다시 내보냄
export { Key, Notice } from '../OfficeParts'

/*
 * 운송 요청 등록(화주 사무용)의 작은 입력 부품. 가장 작은 글자 14px · gray-600 이상 · 누르는 곳 40px
 * errors: Map(data-field 키 → 문구). 문구가 '' 이면 칸 표시만 (문구는 옆 칸에 한 번)
 */
// 앞 글자와 붙여 두어 좁은 칸에서도 * 만 다음 줄로 떨어지지 않게
export function Required() {
  return <span className="whitespace-nowrap text-rose-700" aria-hidden="true">{' '}*</span>
}

/** Field 밖 칸의 오류 한 줄 (id 를 칸의 aria-describedby 로 이음) */
export function FieldError({ id, children, field }) {
  if (!children) return null
  return <p id={id} data-field={field} tabIndex={field ? -1 : undefined} className="mt-1.5 text-[14px] font-medium leading-5 text-rose-700 outline-none">{children}</p>
}

/** 단계 안 칸에 묶이지 않는 오류 (경유지 작업 · 회사 차량 · 거리). 포커스를 받을 수 있게 tabIndex -1 */
export function StepError({ field, children, className = '' }) {
  if (!children) return null
  return (
    <p data-field={field} tabIndex={-1} className={`flex items-start gap-2 rounded-md text-[14px] font-medium leading-5 text-rose-700 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${className}`}>
      <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.3v.2" /></svg>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

// −/+ 버튼 40px: 흰 바탕 테두리형, 누를 수 없으면 회색 (gray-100 바탕 · gray-600 글자)
const STEPPER_BUTTON = `grid size-10 place-items-center rounded-md bg-white text-[18px] text-gray-800 ring-1 ring-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600 disabled:ring-0 ${EASE_COLOR} ${FOCUS}`

export function CountStepper({ label, value, min, max, onChange, unit, field, invalid = false, describedBy }) {
  return (
    <div role="group" aria-label={label} data-field={field} aria-describedby={describedBy}
      className={`flex h-12 items-center justify-between rounded-lg border px-1 ${invalid ? 'border-rose-700 bg-rose-50' : 'border-slate-300 bg-white'}`}>
      <button type="button" aria-label={label + ' 줄이기'} disabled={value <= min} onClick={() => onChange(value - 1)} className={STEPPER_BUTTON}>−</button>
      <output className="text-[15px] font-semibold tabular-nums text-gray-900">{value}{unit}</output>
      <button type="button" aria-label={label + ' 늘리기'} disabled={value >= max} onClick={() => onChange(value + 1)} className={STEPPER_BUTTON}>+</button>
    </div>
  )
}

/** 체크 한 줄 (다른 화물과 함께 · 긴급 · 동의) — 판 전체가 누르는 곳 (44px 이상) */
export function CheckRow({ checked, onChange, children, note, noteId, field, invalid = false, errorId, align = 'center', disabled = false }) {
  return (
    <div className={`rounded-lg border ${invalid ? 'border-rose-300 bg-rose-50' : 'border-gray-200 bg-gray-50'}`}>
      {/* 여백까지 label 이라 판 어디를 눌러도 체크됨 */}
      <label className={`flex min-h-12 cursor-pointer gap-2.5 px-4 py-3 text-[14px] font-medium text-gray-900 ${note ? 'pb-1' : ''} ${align === 'start' ? 'items-start' : 'items-center'}`}>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} data-field={field}
          aria-invalid={invalid || undefined} aria-describedby={[noteId, errorId].filter(Boolean).join(' ') || undefined}
          className={`size-[18px] shrink-0 accent-indigo-700 ${align === 'start' ? 'mt-px' : ''} ${FOCUS}`} />
        <span>{children}</span>
      </label>
      {note && <p id={noteId} className={`pb-3 pl-11 pr-4 ${NOTE}`}>{note}</p>}
    </div>
  )
}
