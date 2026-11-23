import { FOCUS } from '../../common/ui'
import { EASE_COLOR } from '../office'
import { NOTE, NOTE_SUB } from './formStyles'

/** 안내 문장 안의 핵심 사실 (대수 · 금액 · 시각 · km · kg · 차량). 기본 gray-900, 색이 있는 안내 판 안에서는 그 판의 글자색 */
export function Key({ children }) {
  return <b className="font-semibold tabular-nums text-gray-900">{children}</b>
}

// 안내 줄 앞 그림 (장식이라 aria-hidden). 판 색마다 모양이 달라 색만으로 알리지 않음: 안내 i · 주의 세모 · 오류 팔각
const NOTICE_PATH = {
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8v.01',
  warn: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  error: 'M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3zM12 8v4.5M12 16v.01',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3 2',
  truck: 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
}
// tone 없음 = 상태 안내(판 없음) · warn = 주의(옅은 주황 판) · error = 오류(옅은 분홍 판) · info = 페이지 맨 위 할 일 안내(옅은 남색 판, 불러온 요청 한 곳)
const NOTICE_TONE = {
  plain: { box: 'text-gray-800', icon: 'text-gray-600', sub: NOTE_SUB, glyph: 'info' },
  warn: { box: 'rounded-lg bg-amber-50 px-3 py-2.5 text-amber-800 [&_b]:text-inherit', icon: '', sub: 'text-[14px] leading-5', glyph: 'warn' },
  error: { box: 'rounded-lg bg-rose-50 px-3 py-2.5 text-rose-700 [&_b]:text-inherit', icon: '', sub: 'text-[14px] leading-5', glyph: 'error' },
  info: { box: 'rounded-lg bg-indigo-50 px-4 py-3 text-indigo-900 [&_b]:text-inherit', icon: '', sub: 'text-[15px] leading-6', glyph: 'info' },
}

/**
 * 따로 서 있는 상태 · 주의 · 오류 안내 한 줄 (+ 둘째 줄 detail: 이유나 다음 할 일, 해당할 때만)
 * icon: 상태 안내의 그림만 바꿈 (clock · truck · pin). 주의 · 오류 · info 는 판 모양 그림 고정
 * action: 같은 판 오른쪽 버튼 (다시 조회). 좁으면 아래 줄로
 * role · id · data-field · tabIndex 는 글자 묶음에 그대로 붙임 (원래 붙어 있던 곳과 같은 범위 · live 영역을 새로 만들지 않음)
 */
export function Notice({ tone = 'plain', icon, detail, action, className = '', children, ...rest }) {
  if (!children) return null
  const t = NOTICE_TONE[tone]
  // span 으로만 짬: 고르는 카드(label) 안에도 들어가서 (block · flex 로 줄을 나눔)
  return (
    <span className={`text-[15px] leading-6 ${t.box} ${action ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2' : 'block'} ${className}`}>
      <span className="flex min-w-0 items-start gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-indigo-600" {...rest}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`mt-[3px] shrink-0 ${t.icon}`}><path d={NOTICE_PATH[tone === 'plain' ? icon ?? 'info' : t.glyph]} /></svg>
        <span className="block min-w-0">
          <span className="block">{children}</span>
          {detail && <span className={`mt-0.5 block ${t.sub}`}>{detail}</span>}
        </span>
      </span>
      {action}
    </span>
  )
}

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
