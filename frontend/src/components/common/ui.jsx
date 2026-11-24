import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
// 공통 UI 조각 — 모든 화면이 이걸 가져다 씁니다. (모양을 바꿀 땐 여기만 고치면 됩니다)
import EmptyArt from './EmptyArt'
import { Icon } from './consoleIcons'
import { useRadioKeys } from './useRadioKeys'
import { SHIPMENT_STATUS, ASSIGNMENT_STATUS, APPLICATION_STATUS, SETTLEMENT_STATUS, STATUS_COLOR, VEHICLE_STATUS, VERIFY_STATUS, cargoTypeLabel, isCommercialPlate, pickupPassed } from '../../utils/format'

// 로고: 둥근 사각형 안에 화물차를 비워 낸 심볼(화물잇다 트럭 링크) + 글자. 색은 브랜드 잉크(indigo-700)
export function Logo({ light = false }) {
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-tight">
      <LogoMark className={`h-8 w-8 shrink-0 ${light ? 'text-white' : 'text-indigo-700'}`} />
      <span className={light ? 'text-white' : 'text-slate-900'}>화물잇다</span>
    </span>
  )
}

/** 로고 심볼만 (둥근 사각형 + 비워 낸 트럭). 크기 · 색은 className(currentColor) 으로 */
export function LogoMark({ className = '', style }) {
  return (
    <svg viewBox="0 0 1024 1019.827" className={className} style={style} fill="currentColor" fillRule="evenodd" aria-hidden="true">
      <path d="M 864.853 0 L 159.147 0 C 71.253 0 0 71.253 0 159.147 L 0 860.68 C 0 948.575 71.253 1019.827 159.147 1019.827 L 864.853 1019.827 C 952.747 1019.827 1024 948.575 1024 860.68 L 1024 159.147 C 1024 71.253 952.747 0 864.853 0 Z M 120.578 638.933 L 120.578 234.287 L 596.398 234.287 L 596.398 546.343 C 573.404 571.873 560.009 604.608 558.511 638.933 L 467.115 638.933 C 463.642 559.8 398.476 497.431 319.267 497.431 C 240.057 497.431 174.891 559.8 171.418 638.933 L 120.578 638.933 Z M 615.584 234.287 L 615.584 528.506 C 659.292 494.56 718.287 487.837 768.512 511.079 C 818.737 534.321 851.797 583.644 854.21 638.933 L 901.041 638.933 L 901.041 411.717 L 774.16 284.836 L 638.738 284.836 L 638.738 234.287 L 615.584 234.287 Z M 835.092 645.386 C 835.092 574.289 777.457 516.654 706.36 516.654 C 635.264 516.654 577.629 574.289 577.629 645.386 C 577.629 716.482 635.264 774.117 706.36 774.117 C 777.457 774.117 835.092 716.482 835.092 645.386 Z M 319.267 516.69 C 390.363 516.69 447.998 574.325 447.998 645.422 C 447.998 716.518 390.363 774.153 319.267 774.153 C 248.17 774.153 190.535 716.518 190.535 645.422 C 190.535 574.325 248.17 516.69 319.267 516.69 Z" />
      <path d="M 862.196 431.606 L 755.516 324.926 L 662.902 324.926 L 662.902 431.606 L 862.196 431.606 Z" />
      <path d="M 362.418 645.422 C 362.418 630.005 354.194 615.759 340.843 608.051 C 327.491 600.342 311.042 600.342 297.691 608.051 C 284.339 615.759 276.115 630.005 276.115 645.422 C 276.115 660.838 284.339 675.084 297.691 682.793 C 311.042 690.501 327.491 690.501 340.843 682.793 C 354.194 675.084 362.418 660.838 362.418 645.422 Z" />
      <path d="M 727.936 608.015 C 741.287 615.724 749.512 629.969 749.512 645.386 C 749.512 660.802 741.287 675.048 727.936 682.756 C 714.585 690.464 698.136 690.464 684.785 682.756 C 671.434 675.048 663.209 660.802 663.209 645.386 C 663.209 629.969 671.434 615.724 684.785 608.015 C 698.136 600.307 714.585 600.307 727.936 608.015 Z" />
    </svg>
  )
}

/*
 * 정보 한 줄: 라벨 고정 폭 + 값 왼쪽 정렬 (<dl> 안에서). 값이 비면 "-"
 * w: 88 = 휴대폰에서도 한 줄(운행 중 화면) / 140 · 180 = 휴대폰은 위아래, PC는 한 줄
 */
const ROW_COLS = {
  88: 'grid-cols-[88px_minmax(0,1fr)] items-center gap-3',
  140: 'gap-1 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center sm:gap-4',
  180: 'gap-1 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center sm:gap-4',
}
// tone="console"(기사 화면): neutral 괘선 · 이름 16px 700 · 값 17px 800. 기본은 그대로
export function InfoRow({ label, children, w = 140, tone }) {
  if (tone === 'console') {
    return (
      <div className={`grid ${ROW_COLS[w] ?? ROW_COLS[140]} border-b border-neutral-300 px-4 py-3.5 last:border-b-0 sm:px-5`}>
        <dt className="text-[16px] font-bold leading-6 text-neutral-600">{label}</dt>
        <dd className="break-words text-[17px] font-extrabold leading-6 text-neutral-900">{children || '-'}</dd>
      </div>
    )
  }
  return (
    <div className={`grid ${ROW_COLS[w] ?? ROW_COLS[140]} border-b border-slate-100 px-5 py-3.5 last:border-b-0 sm:px-6`}>
      <dt className="text-[15px] text-slate-600">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children || '-'}</dd>
    </div>
  )
}

export function Card({ className = '', children }) {
  return <div className={`rounded-lg border border-slate-200 bg-white p-5 ${className}`}>{children}</div>
}



/*
 * 비활성(진짜 누를 수 없음, design.md 2.1 · 3.5): slate-200 바탕 + slate-600 글자, 링 없음, 마우스를 올려도 그대로
 * 예외 ghost: 바탕 없이 slate-400 글자 (쪽 이동 이전 · 다음 같은 비활성 컨트롤은 대비 기준 1.4.3 예외)
 */
const DISABLED = 'disabled:bg-slate-200 disabled:text-slate-600 disabled:ring-0 disabled:hover:bg-slate-200 disabled:hover:text-slate-600'
const BTN = {
  primary: `bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900 ${DISABLED}`,
  outline: `bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${DISABLED}`,
  danger: `bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 ${DISABLED}`,
  ghost: 'text-slate-600 hover:bg-slate-100 disabled:bg-transparent disabled:text-slate-400 disabled:hover:bg-transparent disabled:hover:text-slate-400',
}
// 키보드 포커스 표시 (버튼 · 링크 · 입력 공통)
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2'
// overflow-hidden 판 안쪽 항목용: 링을 안쪽에 그려 판 가장자리에서 잘리지 않게
export const FOCUS_IN = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600'
const SIZE = {
  sm: 'h-8 px-3 text-[14px]', // 표 안 작은 버튼 (관리자 정산 목록)
  md: 'h-10 px-4 text-sm', // 앱 화면 기본
  lg: 'h-12 px-5 text-base', // 메인 · 폼 제출
}
/*
 * busy: 제출 중. 색 · 포커스는 그대로 두고(disabled 아님) 클릭 · Enter 제출만 막음 + aria-busy
 * disabled: 진짜로 누를 수 없는 상태 (지원 불가 등). 둘은 따로 씀
 */
const BTN_BASE = 'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 active:brightness-95 disabled:cursor-not-allowed disabled:active:brightness-100 aria-busy:cursor-progress'
// Button 과 똑같은 클래스. 버튼처럼 보여야 하는 <Link> 에 씀: <Link className={buttonClass('outline')}>
// eslint-disable-next-line react-refresh/only-export-components
export function buttonClass(variant = 'primary', size = 'md') {
  return `${BTN_BASE} ${SIZE[size]} ${BTN[variant]}`
}
/*
 * tone="console"(기사 화면, 작은모양_통일 규칙 7): 모서리 0 · 48px(lg 56px) · 900 굵기에 가까운 글자
 * primary = 할 일 검정 · outline = 되돌리기 흰 바탕 + 검정 2px · go = 보러 가기 연한 1px · ghost = 밑줄 글자 · danger = 빨강 테두리 · dangerFill = 빨강 바탕
 * 기본(tone 없음) 모양은 그대로
 */
const CON_BASE = `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-none transition-colors motion-reduce:transition-none disabled:cursor-not-allowed aria-busy:cursor-progress ${FOCUS}`
const CON_SIZE = { md: 'h-12 min-w-24 px-4 text-[16px] leading-6', lg: 'h-14 px-5 text-[18px] leading-6' }
const CON_BTN = {
  primary: 'bg-neutral-900 font-extrabold text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-600 disabled:hover:bg-neutral-300',
  outline: 'border-2 border-neutral-900 bg-white font-extrabold text-neutral-900 hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-500 disabled:hover:bg-white',
  go: 'border border-neutral-300 bg-white font-bold text-neutral-900 hover:border-neutral-900',
  ghost: 'font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-600 disabled:text-neutral-500 disabled:no-underline',
  danger: 'border-2 border-red-700 bg-white font-extrabold text-red-700 hover:bg-red-50 disabled:border-neutral-300 disabled:text-neutral-500 disabled:hover:bg-white',
  dangerFill: 'bg-red-700 font-extrabold text-white hover:bg-red-800 active:bg-red-900 disabled:bg-neutral-300 disabled:text-neutral-600',
}
// eslint-disable-next-line react-refresh/only-export-components
export function consoleButtonClass(variant = 'primary', size = 'md') {
  const sz = variant === 'ghost' ? (size === 'lg' ? 'h-14 px-1 text-[18px] leading-6' : 'h-12 px-1 text-[16px] leading-6') : CON_SIZE[size] ?? CON_SIZE.md
  return `${CON_BASE} ${sz} ${CON_BTN[variant] ?? CON_BTN.primary}`
}
export function Button({ variant = 'primary', size = 'md', className = '', busy = false, onClick, tone, ...props }) {
  return (
    <button
      className={`${tone === 'console' ? consoleButtonClass(variant, size === 'lg' ? 'lg' : 'md') : buttonClass(variant, size)} ${className}`}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      // 폼 안에서 Enter 로 제출해도 브라우저가 이 버튼 클릭으로 바꿔 보내므로 여기서 함께 막힘
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...props}
    />
  )
}

/*
 * 입력 칸 묶음: 라벨 + 입력 + 아래 한 줄(오류 또는 도움말)
 * 라벨은 htmlFor 로, 아래 줄은 aria-describedby 로 안쪽 Input · Textarea · Dropdown 에 자동 연결 (context)
 * error(문장) 또는 invalid(문장 없이 표시만)면 라벨 rose-700 · 칸 bg-rose-50 · aria-invalid (design.md 3.5)
 * 입력에 id · aria-* 를 직접 넘기면 그쪽이 우선. Field 하나에 입력은 하나만 (둘이면 각자 id 를 직접 넘길 것)
 */
const FieldCtx = createContext(null)

// skin="office"(화주 운송 요청 등록만): 이름표 14px gray-700 · 도움말 15px gray-700 · 오류 14px rose-700 · * rose-700. 연결 방식은 같음. 없으면 기본 그대로
// tone="console"(기사 화면, 규칙 8 · 9): 이름표 17px 800 neutral-900 · * red-700 · 도움말 16px 600 neutral-600 · 오류 = 경고 그림 + red-700 16px 800. 연결 방식은 같음
export function Field({ label, required, hint, error, invalid = false, skin, tone, children }) {
  const id = useId()
  // Dropdown 은 버튼이라 label htmlFor 로 이으면 라벨 클릭이 목록을 열고 닫음 → 그때는 aria-labelledby 로만 연결
  const [labelOnly, setLabelOnly] = useState(false)
  const bad = !!error || invalid
  const note = error || hint
  const ctx = { id, labelId: `${id}-label`, describedBy: note ? `${id}-note` : undefined, invalid: bad, setLabelOnly }
  const office = skin === 'office'
  // skin="public"(로그인 · 가입 · 비밀번호 찾기, 메인 공개 화면 모양): 이름표 15px 600 slate-800 · 도움말 14px slate-600 · 오류 = 경고 그림 + 14px rose-700. 연결 방식은 같음
  if (skin === 'public') {
    return (
      <div>
        <label id={ctx.labelId} htmlFor={labelOnly ? undefined : id} className={`mb-2 block text-[15px] font-semibold leading-6 ${bad ? 'text-rose-700' : 'text-slate-800'}`}>
          {label} {required && <span className="text-rose-700" aria-hidden="true">*</span>}
        </label>
        <FieldCtx.Provider value={ctx}>{children}</FieldCtx.Provider>
        {note && (error
          ? (
            <p id={ctx.describedBy} className="mt-2 flex items-start gap-1.5 text-[14px] font-medium leading-5 text-rose-700">
              <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.3v.2" /></svg>
              <span className="min-w-0">{note}</span>
            </p>
          )
          : <p id={ctx.describedBy} className="mt-2 text-[14px] leading-5 text-slate-600">{note}</p>)}
      </div>
    )
  }
  if (tone === 'console') {
    return (
      <div>
        <label id={ctx.labelId} htmlFor={labelOnly ? undefined : id} className={`mb-1.5 block text-[17px] font-extrabold leading-6 ${bad ? 'text-red-700' : 'text-neutral-900'}`}>
          {label} {required && <span className="text-red-700" aria-hidden="true">*</span>}
        </label>
        <FieldCtx.Provider value={ctx}>{children}</FieldCtx.Provider>
        {note && (error
          ? <p id={ctx.describedBy} className="mt-2 flex items-start gap-2 text-[16px] font-extrabold leading-6 text-red-700"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">{note}</span></p>
          : <p id={ctx.describedBy} className="mt-1.5 text-[16px] font-semibold leading-6 text-neutral-600">{note}</p>)}
      </div>
    )
  }
  return (
    <div>
      <label id={ctx.labelId} htmlFor={labelOnly ? undefined : id} className={office ? `mb-1.5 block text-[14px] font-medium ${bad ? 'text-rose-700' : 'text-gray-700'}` : `mb-1.5 block text-sm font-medium ${bad ? 'text-rose-700' : 'text-slate-700'}`}>
        {label} {required && <span className={office ? 'text-rose-700' : 'text-rose-500'} aria-hidden="true">*</span>}
      </label>
      <FieldCtx.Provider value={ctx}>{children}</FieldCtx.Provider>
      {note && <p id={ctx.describedBy} className={office ? `mt-1.5 ${error ? 'text-[14px] font-medium leading-5 text-rose-700' : 'text-[15px] leading-6 text-gray-700'}` : `mt-1 text-[14px] ${error ? 'text-rose-600' : 'text-slate-600'}`}>{note}</p>}
    </div>
  )
}

/** Field 안이면 id · aria-describedby · aria-invalid 를 채움 (직접 넘긴 값이 우선) */
function useFieldProps(props) {
  const f = useContext(FieldCtx)
  if (!f) return props
  // Field 아래 줄(오류 · 도움말)을 먼저 읽고, 직접 넘긴 설명은 그 뒤에
  const describedBy = [f.describedBy, props['aria-describedby']].filter(Boolean).join(' ') || undefined
  return {
    ...props,
    id: props.id ?? f.id,
    'aria-describedby': describedBy,
    'aria-invalid': props['aria-invalid'] ?? (f.invalid || undefined),
  }
}

// aria-invalid 면 칸 배경만 rose-50 (높이 · 테두리 그대로)
const INPUT_BASE = 'w-full rounded-lg border border-slate-500 bg-white px-3.5 outline-none transition-colors motion-reduce:transition-none placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 disabled:bg-slate-50 aria-invalid:bg-rose-50'
const INPUT = `${INPUT_BASE} h-11 text-sm`
// big: 휴대폰에서 쓰는 큰 입력칸 (높이 48px · 글자 16px) / className 은 기본 모양 뒤에 덧붙임
// tone="console"(기사 화면, 규칙 8): 48px · 18px · 2px 검정 · 모서리 0 · 오류(aria-invalid)면 빨강 테두리. big 은 무시 (늘 48px)
const CON_INPUT = `block w-full rounded-none border-2 border-neutral-900 bg-white px-3 text-[18px] font-bold leading-7 text-neutral-900 placeholder:font-semibold placeholder:text-neutral-500 aria-invalid:border-red-700 disabled:border-neutral-300 disabled:bg-neutral-100 disabled:text-neutral-600 read-only:bg-neutral-50 ${FOCUS}`
export function Input({ big = false, className = '', tone, ...props }) {
  const look = tone === 'console' ? `${CON_INPUT} h-12` : big ? `${INPUT_BASE} h-12 text-[16px]` : INPUT
  return <input className={`${look} ${className}`} {...useFieldProps(props)} />
}
export function Textarea({ tone, ...props }) {
  return <textarea className={tone === 'console' ? `${CON_INPUT} min-h-28 py-2.5` : `${INPUT} h-auto min-h-24 py-2.5`} {...useFieldProps(props)} />
}

/*
 * 상태 아이콘 (직접 그린 24px 선 아이콘) — 글자만으로는 비슷해 보이는 상태를 모양으로도 구분
 * 배차 대기 = 시계, 배차 완료 = 사람+체크, 출발 = 화살표, 상차 완료 = 상자, 운송 중 = 트럭, 하차 완료 = 원 체크, 완료 = 상자 3개, 취소 = X
 * 키는 '아이콘 키' (format.js 상태 표의 icon). 요청 PICKED_UP(운송 중) 은 IN_TRANSIT 그림, 배차 PICKED_UP(상차 완료) 은 상자
 */
const STATUS_PATH = {
  REQUESTED: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  ASSIGNED: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M15.5 11.5l2 2 4.5-4.5',
  DEPARTED: 'M4 12h14M13 6l6 6-6 6',
  PICKED_UP: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  IN_TRANSIT: 'M2 5h12v11H2zM14 9h4l3 4v3h-7M7 19.5a2 2 0 100-4 2 2 0 000 4zM17 19.5a2 2 0 100-4 2 2 0 000 4z',
  DELIVERED: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM8 12.5l2.8 2.8L16 9.5',
  COMPLETED: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM8 12.5l2.8 2.8L16 9.5',
  CANCELLED: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9 9l6 6M15 9l-6 6',
}
/*
 * animate: 처음 그릴 때는 가만히, 그 뒤 status 가 바뀐 순간에만 한 번(1초 안) 움직임 (design.md 2.6 · 3.1, 끝없는 반복 없음)
 *          사이드바(.si-hover)는 마우스를 올리거나 포커스할 때마다 한 번
 * 배차 대기 = 시곗바늘이 한 바퀴 / 배차 완료 = 체크가 그려지고 반짝 / 운송 중 = 트럭이 덜컹 + 길이 흐름
 * 완료 = 상자 3개가 번갈아 들썩 / 취소 = X가 고개를 저음. 움직임 줄이기 설정이면 전부 멈춤(index.css .si-a)
 */
export function StatusIcon({ status, className = 'h-4 w-4', animate = false }) {
  // plays: status 가 바뀐 횟수 (0 = 처음 그대로 → 정지). 바뀔 때마다 svg key 를 바꿔 애니메이션을 처음부터 한 번 재생
  const [seen, setSeen] = useState(status)
  const [plays, setPlays] = useState(0)
  if (seen !== status) {
    setSeen(status)
    if (animate) setPlays((n) => n + 1)
  }
  const d = STATUS_PATH[status]
  if (!d) return null
  const a = (cls) => (animate ? `si-a ${cls}` : undefined)
  let body = <path d={d} />
  if (status === 'REQUESTED') {
    body = (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 12l3.2 2" />
        <path d="M12 12V6.5" className={a('si-spin')} />
      </>
    )
  } else if (status === 'ASSIGNED') {
    body = (
      <>
        <path d="M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0" />
        <path d="M15.5 11.5l2 2 4.5-4.5" pathLength="10" className={a('si-draw')} />
        {animate && <path d="M20 2.5v2.4M18.8 3.7h2.4" strokeWidth="1.6" className="si-a si-twinkle" />}
      </>
    )
  } else if (status === 'IN_TRANSIT') {
    body = (
      <>
        <g className={a('si-bob')}>
          <path d="M2 4.5h12v10.5H2zM14 8h4l3 4v3h-7" />
          <circle cx="6.5" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
        </g>
        {animate && <path d="M1 22h22" strokeWidth="1.6" strokeDasharray="2.5 3.5" className="si-a si-road" />}
      </>
    )
  } else if (status === 'CANCELLED') {
    // X가 "아니요" 하듯 좌우로 고개를 저음
    body = (
      <g className={a('si-shake')}>
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9l6 6M15 9l-6 6" />
      </g>
    )
  } else if (status === 'COMPLETED') {
    // 상자 3개 (아래 둘 + 위 하나)
    body = (
      <>
        <rect x="2.5" y="12.5" width="8.5" height="8.5" rx="1" className={a('si-hop')} />
        <rect x="13" y="12.5" width="8.5" height="8.5" rx="1" className={a('si-hop si-d2')} />
        <rect x="7.75" y="3" width="8.5" height="8.5" rx="1" className={a('si-hop si-d3')} />
      </>
    )
  }
  return (
    <svg key={plays} viewBox="0 0 24 24" className={`shrink-0 overflow-visible ${animate && plays > 0 ? 'si-play ' : ''}${className}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>
  )
}

/*
 * 화물 · 차량 표시 (직접 그린 아이콘)
 * 화물: 종류마다 아이콘. 색은 조심할 짐(냉동 · 냉장 · 파손)에만 → 표를 훑을 때 그것만 눈에 띄게
 * 차량: 회색 아이콘 + 차종, 톤수는 진하게
 * 서버 값의 띄어쓰기가 달라도("파손주의" / "파손 주의") 낱말로 찾음
 */
const CARGO_KIND = [
  { key: '냉동', tile: 'bg-blue-100 text-blue-700', d: 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9 4l3 2.2L15 4M9 20l3-2.2 3 2.2' },
  { key: '냉장', tile: 'bg-sky-100 text-sky-700', d: 'M10 13.5V5a2 2 0 114 0v8.5a4 4 0 11-4 0zM12 10v6' },
  { key: '파손', tile: 'bg-rose-100 text-rose-700', d: 'M7.5 3h9l-.6 5.2a3.9 3.9 0 01-7.8 0zM12 12v8M8.5 20.5h7M11 6.5l1.5 1.5-1 1' },
  { key: '가구', tile: 'bg-slate-100 text-slate-600', d: 'M4.5 11V8a2 2 0 012-2h11a2 2 0 012 2v3M2.5 13a2 2 0 014 0v1h11v-1a2 2 0 014 0v5h-19zM5 18v2.5M19 18v2.5' },
  { key: '가전', tile: 'bg-slate-100 text-slate-600', d: 'M4.5 11V8a2 2 0 012-2h11a2 2 0 012 2v3M2.5 13a2 2 0 014 0v1h11v-1a2 2 0 014 0v5h-19zM5 18v2.5M19 18v2.5' },
  { key: '건축', tile: 'bg-slate-100 text-slate-600', d: 'M3 6h18v12H3zM3 12h18M9 6v6M15 12v6' },
  { key: '팔레트', tile: 'bg-slate-100 text-slate-600', d: 'M6 4.5h12v9H6zM3 15h18M3 19.5h18M5 15v4.5M12 15v4.5M19 15v4.5' },
  { key: '박스', tile: 'bg-slate-100 text-slate-600', d: 'M4 8h16v11H4zM4 8l2-3.5h12L20 8M10 8v4h4V8' },
]
const CARGO_DEFAULT = { tile: 'bg-slate-100 text-slate-600', d: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8' }
const cargoKind = (t = '') => CARGO_KIND.find((k) => t.replace(/\s/g, '').includes(k.key)) ?? CARGO_DEFAULT
// ver18: 품목 코드 → 아이콘 낱말 (온도 · 파손 주의가 있으면 그 색이 먼저)
const CARGO_CODE_KEY = { FURNITURE_APPLIANCE: '가구', CONSTRUCTION: '건축', PACKAGED_MACHINERY: '박스', HOUSEHOLD: '박스' }
const cargoKindOf = (type, temperature, fragile) => {
  if (temperature === 'FROZEN') return cargoKind('냉동')
  if (temperature === 'CHILLED') return cargoKind('냉장')
  if (fragile) return cargoKind('파손')
  return CARGO_CODE_KEY[type] ? cargoKind(CARGO_CODE_KEY[type]) : cargoKind(type ?? '')
}

/** 화물 태그. type = 품목 코드(cargoType), temperature · fragile 을 넘기면 냉장 · 냉동 · 파손 색으로 */
export function CargoTag({ type, temperature, fragile, size = 'md' }) {
  const k = cargoKindOf(type, temperature, fragile)
  const box = size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-7 w-7 rounded-lg'
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className={`grid shrink-0 place-items-center ${box} ${k.tile}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={k.d} /></svg>
      </span>
      <span className="truncate font-semibold text-slate-900">{cargoTypeLabel(type)}</span>
    </span>
  )
}

// 차종 아이콘: 카고 = 열린 짐칸, 탑차 = 닫힌 상자, 윙바디 = 날개 열린 상자, 냉장탑차 = 상자 + 온도계, 냉동탑차 = 상자 + 눈꽃, 무관 = 트럭 윤곽
const VEHICLE_ICON = {
  CARGO: 'M2 13h12V9H2zM14 9h4l3 3.5V16h-7M14 16H2v-3M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
  BOX: 'M2 6h12v10H2zM2 10h12M14 9h4l3 3.5V16h-7M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
  WING_BODY: 'M2 7h12v9H2zM2 7l4-3.5M14 7l-4-3.5M14 9h4l3 3.5V16h-7M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
  REFRIGERATED: 'M2 6h12v10H2zM8 8v4.5a1.6 1.6 0 11-1 0V8a.5.5 0 011 0zM14 9h4l3 3.5V16h-7M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
  FREEZER: 'M2 6h12v10H2zM8 8.5v5M5.8 9.8l4.4 2.4M10.2 9.8l-4.4 2.4M14 9h4l3 3.5V16h-7M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z',
}
const VEHICLE_ANY = 'M2 6h12v10H2zM14 9h4l3 3.5V16h-7M6 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z'

/** 차종 아이콘만 (차종 칩 등). 색은 className(text-*)으로 */
export function VehicleIcon({ type, className = 'h-4 w-4' }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={VEHICLE_ICON[type] ?? VEHICLE_ANY} /></svg>
}

export function VehicleTag({ type, label, ton, align = false }) {
  return (
    <span className={`inline-flex items-center text-[14px] text-slate-600 ${align ? 'gap-2' : 'gap-1.5'}`}>
      {/* align: 위 CargoTag 타일(28px)과 같은 칸에 아이콘을 세워 위아래 줄을 맞춤 */}
      <span className={align ? 'grid w-7 shrink-0 place-items-center' : 'shrink-0'} aria-hidden="true">
        <VehicleIcon type={type} />
      </span>
      <span>{label}</span>
      {ton && <b className="font-semibold text-slate-900">{ton}</b>}
    </span>
  )
}

/** 배차 대기인데 상차가 가까울 때(또는 이미 지났을 때) 상태 배지 옆에 붙는 작은 경고 */
export function SoonTag({ at }) {
  const late = pickupPassed(at)
  return (
    <span
      className={`ml-2 inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold ${late ? 'text-slate-600' : 'text-rose-600'}`}
      title={late ? '상차 시각이 지났는데 아직 배차 전이에요' : '상차 시각이 3시간 안으로 다가왔는데 아직 배차 전이에요'}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 1.5M9 2h6" /></svg>
      {late ? '상차 시각 지남' : '상차 임박'}
    </span>
  )
}

/** 긴급 요청 표시 (design.md 3.1: 흰 칩 + 색 점 + 글자) */
export function UrgentTag() {
  return <span className="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-[14px] font-semibold text-slate-800"><span className="size-1.5 rounded-full bg-rose-500" aria-hidden="true" />긴급</span>
}

/*
 * 경로 두 줄: 출발(채운 점) → 도착(빈 점), 시 · 구는 진하게 나머지 주소는 옅게
 * sub: 각 줄 위에 붙는 작은 글 (예: "상차 11.05 09:00"), action: 각 줄 오른쪽 (예: 길찾기 버튼)
 */
export function RouteLines({ from, to, fromSub, toSub, fromAction, toAction, size = 'md' }) {
  const text = size === 'lg' ? 'text-[17px] leading-6' : 'text-[16px] leading-5'
  const top = size === 'lg' ? (fromSub ? 'top-[25px]' : 'top-[7px]') : (fromSub ? 'top-[23px]' : 'top-[5px]')
  return (
    <ol className="relative space-y-3 pl-5">
      <span className={`absolute bottom-3 left-[4.5px] w-px bg-slate-300 ${fromSub ? 'top-7' : 'top-3'}`} aria-hidden="true" />
      {[[from, fromSub, fromAction, '출발', 'bg-indigo-600'], [to, toSub, toAction, '도착', 'border-2 border-indigo-600 bg-white']].map(([addr, sub, action, label, dot]) => {
        const words = (addr ?? '-').split(' ')
        return (
          <li key={label} className="relative flex items-start justify-between gap-3">
            <span className={`absolute -left-5 z-10 h-2.5 w-2.5 rounded-full ${top} ${dot}`} aria-hidden="true" />
            <div className="min-w-0">
              {sub && <p className="mb-0.5 text-[14px] font-semibold text-slate-600">{sub}</p>}
              <p className={text}>
                <span className="sr-only">{label} </span>
                <span className="font-semibold text-slate-900">{words.slice(0, 2).join(' ')}</span>
                {words.length > 2 && <span className="text-slate-600"> {words.slice(2).join(' ')}</span>}
              </p>
            </div>
            {action}
          </li>
        )
      })}
    </ol>
  )
}

/** 길찾기 (카카오맵 검색으로 열기 — 서버 없이 주소만 넘김) */
export function MapLink({ addr }) {
  if (!addr) return null
  return (
    <a
      href={`https://map.kakao.com/link/search/${encodeURIComponent(addr)}`}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}
      aria-label={`${addr} 길찾기 (카카오맵, 새 창)`}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z" /></svg>
      길찾기
    </a>
  )
}

/** 페이지 머리: 아이콘 타일 + 작은 위치 글 + 제목(건수 알약) + 한 줄 설명 (화주 · 기사 공통) */
// headingRef: 제목으로 포커스를 옮겨야 할 때만 넘김 (그때만 tabIndex=-1 + 포커스 표시)
export function PageHead({ icon, tile = 'bg-slate-900 text-white', group, title, count, desc, right, headingRef }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg sm:h-14 sm:w-14 ${tile}`} aria-hidden="true">{icon}</span>
        <div className="min-w-0">
          {group && <p className="text-[14px] font-semibold text-slate-600">{group}</p>}
          <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={`mt-0.5 flex items-center gap-2.5 text-[23px] font-bold leading-tight tracking-[-0.02em] text-slate-900 sm:text-[26px] ${headingRef ? `rounded ${FOCUS}` : ''}`}>
            {title}
            {count != null && (
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-white px-2 text-[15px] font-bold leading-none tabular-nums text-slate-700 ring-1 ring-slate-200">
                {count}<span className="sr-only">건</span>
              </span>
            )}
          </h1>
          {desc && <p className="mt-1 hidden text-[15px] text-slate-600 sm:block">{desc}</p>}
        </div>
      </div>
      {right}
    </div>
  )
}

/** 줄 아이콘 하나 (24px 선 아이콘 path 문자열) */
export function LineIcon({ d, className = 'h-6 w-6 sm:h-7 sm:w-7' }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
}

/*
 * 상태 배지: 흰 바탕 + 옅은 테두리 + 앞의 작은 점(또는 상태 아이콘), 글자는 진한 회색
 * 색은 점 하나에만 써서 표 안에서 시끄럽지 않게. 점 · 아이콘은 가만히 (상태가 바뀐 순간에만 아이콘이 한 번, design.md 2.6 · 3.1)
 */
function Badge({ map, value, icon = false }) {
  const s = map[value] ?? { label: value ?? '-', dot: 'bg-slate-400' }
  const iconKey = s.icon ?? value
  return (
    <span className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-[13.5px] font-semibold leading-none text-slate-800 shadow-[0_1px_0_rgba(15,23,42,0.03)]">
      {icon ? (
        <StatusIcon status={iconKey} className={`h-4 w-4 ${STATUS_COLOR[iconKey] ?? 'text-slate-400'}`} animate />
      ) : (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className={`relative h-2 w-2 rounded-full ${s.dot}`} />
        </span>
      )}
      {s.label}
    </span>
  )
}
// 상태 배지 4종 (2차_내용 1-4): 요청 · 배차 · 지원서 · 정산. 라벨 · 색은 format.js 상태 표
export const ShipmentBadge = ({ status }) => <Badge map={SHIPMENT_STATUS} value={status} icon />
export const AssignmentBadge = ({ status }) => <Badge map={ASSIGNMENT_STATUS} value={status} icon />
export const ApplicationBadge = ({ status }) => <Badge map={APPLICATION_STATUS} value={status} icon />
export const SettlementBadge = ({ status }) => <Badge map={SETTLEMENT_STATUS} value={status} />
export const VehicleBadge = ({ status }) => <Badge map={VEHICLE_STATUS} value={status} />
export const VerifyBadge = ({ status }) => <Badge map={VERIFY_STATUS} value={status} />

// 번호판 모양. 영업용(바·사·아·자·배)은 노란 바탕, 그 외는 흰 바탕
// tone="console"(기사 화면): 모서리 4px (작은모양_통일 규칙 3 예외 = 실제 번호판 모양). 기본은 그대로
export function Plate({ number, tone }) {
  const commercial = isCommercialPlate(number)
  return (
    <span
      title={commercial ? '영업용 (노란 번호판)' : undefined}
      className={`${tone === 'console' ? 'rounded-[4px]' : 'rounded-md'} border-2 border-slate-800 px-2.5 py-1 text-[17px] font-bold tracking-wide text-slate-900 ${commercial ? 'bg-yellow-300' : 'bg-white'}`}
    >
      {number}
    </span>
  )
}

/*
 * 오류는 role="alert"(바로 읽음), 안내 · 완료는 role="status"(하던 말 끝나고 읽음)
 * live: 바깥 칸을 늘 그려 두고 문구만 넣고 뺌 → 화면 읽기 프로그램이 새 문구를 확실히 읽음
 *       (빈 칸도 요소라 space-y-* 안에 두면 간격이 생김 → 간격 묶음 밖에 두고 className 으로 여백)
 * quiet: 모양은 같고 role 없음 → 들어올 때마다 읽히지 않는 고정 안내 (예: 지난 거절 사유). live 보다 우선
 */
export function Alert({ type = 'error', live = false, quiet = false, className = '', onClose, tone, children }) {
  const role = quiet ? undefined : type === 'error' ? 'alert' : 'status'
  let box = null
  if (children && tone === 'console') {
    box = <ConsoleAlertBox type={type} className={className} onClose={onClose}>{children}</ConsoleAlertBox>
  } else if (children && type === 'error') {
    // 오류: 분홍 박스 없이 경고 아이콘 + rose-700 한 줄 (design.md 3.5, fix-backlog 1 공통)
    box = (
      <p className={`flex items-start gap-2 text-sm font-medium text-rose-700 ${className}`}>
        <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.3v.2" /></svg>
        <span className="min-w-0">{children}</span>
      </p>
    )
  } else if (children) {
    const cls = type === 'info' ? 'bg-indigo-50 text-indigo-700 ring-indigo-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    // onClose: 오른쪽에 작은 "닫기" (info · success 만). 음수 여백으로 상자 높이는 그대로
    box = onClose ? (
      <div className={`flex items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm ring-1 ${cls} ${className}`}>
        <span className="min-w-0">{children}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="알림 닫기"
          className={`-my-1 -mr-1.5 h-7 shrink-0 rounded-md px-1.5 text-sm font-semibold ${type === 'info' ? 'hover:text-indigo-900' : 'hover:text-emerald-900'} ${FOCUS}`}
        >
          닫기
        </button>
      </div>
    ) : (
      <div className={`rounded-lg px-4 py-3 text-sm ring-1 ${cls} ${className}`}>{children}</div>
    )
  }
  if (!box && (quiet || !live)) return null
  return <div role={role}>{box}</div>
}

/*
 * tone="console"(기사 화면) 문구 모양 — 작은모양_통일 규칙 9. role · live 동작은 Alert 그대로
 * 오류 = 경고 그림 + red-700 16px 800 (상자 없음) · 완료 = 체크 + green-700 (상자 없음) · 안내 = 회색 바탕 + 왼쪽 4px 검정 막대 16px 700
 * onClose(info · success 만, 기본과 같음): 오른쪽 48px 밑줄 글자 버튼 "닫기"
 */
function ConsoleAlertBox({ type, className, onClose, children }) {
  const close = onClose && type !== 'error' && (
    <button type="button" onClick={onClose} aria-label="알림 닫기" className={`h-12 shrink-0 px-2 text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 transition-colors hover:text-neutral-600 motion-reduce:transition-none ${FOCUS}`}>
      닫기
    </button>
  )
  if (type === 'info') {
    return (
      <div className={`flex items-center justify-between gap-3 border-l-4 border-neutral-900 bg-neutral-100 px-3 text-[16px] font-bold leading-6 text-neutral-900 ${className}`}>
        <span className="min-w-0 py-3">{children}</span>
        {close}
      </div>
    )
  }
  const ok = type !== 'error'
  return (
    <div className={`flex items-start justify-between gap-3 text-[16px] font-extrabold leading-6 ${ok ? 'text-green-700' : 'text-red-700'} ${className}`}>
      <p className={`flex min-w-0 items-start gap-2 ${close ? 'py-3' : ''}`}>
        <Icon name={ok ? 'check' : 'warn'} className="mt-0.5" />
        <span className="min-w-0">{children}</span>
      </p>
      {close}
    </div>
  )
}

export function Empty({ title, desc, action, bare = false, art, tone }) {
  // bare: 이미 흰 판 안에 들어갈 때 (테두리 없이) · art: 상태 코드(REQUESTED · IN_TRANSIT · COMPLETED …)면 그 상태 그림
  // tone="console"(기사 화면, 규칙 10): 검정 1px 판 · 모서리 0 · 같은 그림(9px 글자 없이 · 움직이지 않음) · 제목 18px 900 · 설명 16px 600
  //   버튼은 부르는 쪽이 BTN_PRIMARY 로
  if (tone === 'console') {
    return (
      <div className={`flex flex-col items-center px-6 py-14 text-center ${bare ? '' : 'rounded-none border border-neutral-900 bg-white'}`}>
        <EmptyArt kind={art} tone="console" fallback={<EmptyTruck plain />} />
        <p className="mt-5 text-[18px] font-black leading-7 text-neutral-900">{title}</p>
        {desc && <p className="mt-1.5 text-[16px] font-semibold leading-6 text-neutral-600">{desc}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    )
  }
  return (
    <div className={`flex flex-col items-center px-6 py-14 text-center ${bare ? '' : 'rounded-lg border border-slate-200 bg-white'}`}>
      <EmptyArt kind={art} fallback={<EmptyTruck />} />
      <p className="mt-5 text-[17px] font-bold text-slate-800">{title}</p>
      {desc && <p className="mt-1.5 text-[15px] text-slate-600">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** 빈 화면 그림: 정면에서 본 회색 화물차 (plain: 안의 9px "화물잇다" 글자 없이 — 기사 화면) */
function EmptyTruck({ plain = false }) {
  return (
    <svg viewBox="0 0 160 112" width="160" height="112" aria-hidden="true">
      <ellipse cx="80" cy="101" rx="60" ry="4" fill="#e2e8f0" />
      {/* 짐칸 */}
      <rect x="40" y="6" width="80" height="34" rx="4" fill="#e2e8f0" />
      <path d="M58 12v22M73 12v22M87 12v22M102 12v22" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
      {/* 운전석 */}
      <path d="M26 46q0-6 6-6h96q6 0 6 6v42H26z" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="2" />
      <path d="M36 48h88l6 14H30z" fill="#e2e8f0" />
      {!plain && <text x="80" y="77" textAnchor="middle" fontSize="9" fontWeight="700" fill="#94a3b8" fontFamily="inherit">화물잇다</text>}
      {/* 라이트 · 범퍼 */}
      <rect x="32" y="82" width="22" height="7" rx="3.5" fill="#94a3b8" />
      <rect x="106" y="82" width="22" height="7" rx="3.5" fill="#94a3b8" />
      <rect x="64" y="83" width="32" height="5" rx="2" fill="#cbd5e1" />
      {/* 바퀴 */}
      <rect x="34" y="90" width="16" height="10" rx="2" fill="#94a3b8" />
      <rect x="110" y="90" width="16" height="10" rx="2" fill="#94a3b8" />
    </svg>
  )
}

// tone="console"(기사 화면, 규칙 10): 16px 700 neutral-600 글자만
export function Loading({ tone } = {}) {
  if (tone === 'console') return <div role="status" className="py-16 text-center text-[16px] font-bold text-neutral-600">불러오는 중…</div>
  return <div role="status" className="py-16 text-center text-sm text-slate-600">불러오는 중…</div>
}

// PageResponse { page(1부터), totalPages, hasNext }
export function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
  return (
    <nav aria-label="쪽 이동" className="mt-6 flex justify-center gap-1">
      <Button variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>이전</Button>
      {pages.map((p) => (
        <button key={p} type="button" aria-label={`${p}쪽`} aria-current={p === page ? 'page' : undefined} onClick={() => onChange(p)} className={`h-10 w-10 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${p === page ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{p}</button>
      ))}
      <Button variant="ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>다음</Button>
    </nav>
  )
}

// 상차지 → 하차지 표시
export function Route({ from, to, compact = false }) {
  return (
    <div className={`flex ${compact ? 'items-center gap-2' : 'flex-col gap-2'} min-w-0 text-sm`}>
      <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" /><span className="truncate">{from}</span></span>
      {compact && <span className="text-slate-300">→</span>}
      <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full border-2 border-indigo-600 bg-white" /><span className="truncate">{to}</span></span>
    </div>
  )
}


// ===== 드롭다운 (브라우저 기본 select 대신 — 목록 모양까지 디자인 통일) =====
// options: [{ value, label }]. 키보드: ↑↓ 이동, Enter/Space 선택, Esc 닫기
// Field 밖에서 쓸 때 오류 표시: invalid(aria-invalid) · describedBy(오류 줄 id). Field 안이면 Field 값을 씀
// focusClass: 키보드 포커스 표시 (기본 FOCUS 링). 칸 자체에 포커스 표시가 따로 있는 곳(메인 요금 검색 칸 바탕 · 요청 작성 칸 링)은 ''
// tone="console"(기사 화면, 규칙 1 · 13): 화살표는 늘 아래(돌지 않음) · 목록 모서리 0 · 검정 2px · 그림자 없음 · 칸 48px · 고른 칸 검정 바탕 흰 글자
export function Dropdown({ id: idProp, value, onChange, options, labelledBy, invalid, describedBy, className = '', buttonClassName = '', focusClass = FOCUS, tone }) {
  const con = tone === 'console'
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const selected = options.find((o) => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const onDoc = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  // Field 안: 라벨 클릭으로 열리고 닫히지 않게 htmlFor 를 끄고 aria-labelledby 로만 이음 (직접 준 labelledBy 가 우선)
  const f = useContext(FieldCtx)
  const autoId = useId()
  const id = idProp ?? autoId
  const nameBy = labelledBy ?? f?.labelId
  const setLabelOnly = f?.setLabelOnly
  useEffect(() => {
    if (!setLabelOnly) return
    setLabelOnly(true)
    return () => setLabelOnly(false)
  }, [setLabelOnly])

  const choose = (o) => {
    onChange(o.value)
    setOpen(false)
    btnRef.current?.focus()
  }
  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        openList()
      }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        id={id}
        ref={btnRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined} // 닫혀 있으면 목록이 없으므로 가리키지 않음
        aria-labelledby={nameBy ? `${nameBy} ${id}` : undefined}
        aria-describedby={describedBy ?? f?.describedBy}
        aria-invalid={(invalid ?? f?.invalid) || undefined}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-2 text-left outline-none ${focusClass} ${buttonClassName}`}
      >
        {/* 고른 값이 바뀌면 글자가 아래에서 살짝 떠오름 (움직임 줄이기면 바로) */}
        <span key={selected?.value} className="truncate motion-safe:animate-[co-swap_260ms_ease-out_both]">{selected?.label}</span>
        {con
          ? <Icon name="down" className="text-neutral-900" />
          : <svg viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </button>
      {open && (
        <ul id={`${id}-list`} role="listbox" className={con ? 'absolute left-0 top-full z-30 mt-1 min-w-full overflow-hidden rounded-none border-2 border-neutral-900 bg-white' : 'absolute left-0 top-full z-30 mt-2 min-w-full overflow-hidden rounded-lg border border-slate-200 bg-white py-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)]'}>
          {options.map((o, i) => {
            const isSel = o.value === value
            return (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={isSel}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                className={con
                  ? `flex h-12 cursor-pointer items-center justify-between gap-6 whitespace-nowrap px-4 text-[16px] font-bold ${isSel ? 'bg-neutral-900 text-white' : i === active ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-900'}`
                  : `flex cursor-pointer items-center justify-between gap-6 whitespace-nowrap px-4 py-2.5 text-base ${i === active ? 'bg-slate-100' : ''} ${isSel ? 'font-semibold text-indigo-700' : 'text-slate-800'}`}
              >
                {o.label}
                {isSel && con && <Icon name="check" />}
                {isSel && !con && <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ===== 선택 버튼 묶음 (라디오) — 차종·톤수·화물처럼 2~4개 중 하나 (design.md 3.3) =====
// options: [{ value, label }]. label을 주면 위에 보이는 이름, 아니면 labelledBy로 바깥 이름과 연결
// manual: 방향키는 포커스만, Space · Enter 로 고름 (고르는 즉시 저장 요청이 가는 곳)
// disabled: 저장 중처럼 잠깐 못 고를 때. 기본 disabled 를 쓰면 포커스가 빠지므로 aria-disabled + 고르기만 막음 (방향키 이동은 됨)
// labelClassName: 위 이름 글자 모양 (기본은 폼 칸 이름 15px). 목록 줄 안 작은 이름처럼 다를 때만 넘김
/** 선정만 되고 기사님이 아직 수락 전인 요청 배지 (목록 · 상세 공통). 수락하면 일반 "배차 완료" 배지로 */
export function PendingAcceptBadge() {
  return <span className="inline-flex h-7 items-center rounded-md bg-amber-50 px-2.5 text-[14px] font-semibold text-amber-700 ring-1 ring-amber-200">수락 대기</span>
}

// size="lg": 칸 높이 44px (메인 공개 화면 요금 계산기). 기본(없음)은 그대로 40px
export function Segment({ label, labelledBy, value, onChange, options, manual = false, disabled = false, className = '', labelClassName = 'text-[15px] font-semibold text-slate-700', size }) {
  const id = useId()
  const pick = disabled ? () => {} : onChange
  const { groupProps, itemProps } = useRadioKeys({ values: options.map((o) => o.value), value, onChange: pick, manual })
  const sel = options.findIndex((o) => o.value === value)
  return (
    <div className={className}>
      {label && <p id={id} className={labelClassName}>{label}</p>}
      <div role="radiogroup" aria-labelledby={label ? id : labelledBy} aria-disabled={disabled || undefined} {...groupProps} className={`${label ? 'mt-2 ' : ''}relative grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-300 ${disabled ? 'opacity-60' : ''}`}>
        {/* 고른 칸 검정 바탕은 한 장이 미끄러져 옮겨 감 (칸 폭 = (전체 - 안쪽 여백 8 - 틈 4×(n-1)) / n, 한 칸 = 자기 폭 + 틈 4) */}
        {sel >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-1 rounded-md bg-slate-900 transition-transform duration-300 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
            style={{ width: `calc((100% - 8px - ${4 * (options.length - 1)}px) / ${options.length})`, transform: `translateX(calc(${sel} * (100% + 4px)))` }}
          />
        )}
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-disabled={disabled || undefined}
              {...itemProps(i)}
              onClick={() => pick(o.value)}
              className={`relative ${size === 'lg' ? 'h-11' : 'h-10'} whitespace-nowrap rounded-md px-1 text-[14px] font-semibold transition-colors duration-300 motion-reduce:transition-none ${FOCUS} ${
                on ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ===== 계속 움직이는 연출의 일시정지 버튼 (design.md 2.6: 5초 넘게 스스로 움직이면 멈출 수 있어야 함) =====
// size="lg": 누르는 칸 44px (메인 공개 화면). 기본(없음)은 그대로 36px
export function PauseToggle({ paused, onToggle, className = '', size }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={paused ? '움직임 다시 재생' : '움직임 멈추기'}
      title={paused ? '움직임 다시 재생' : '움직임 멈추기'}
      className={`grid ${size === 'lg' ? 'h-11 w-11' : 'h-9 w-9'} place-items-center rounded-full bg-white/95 text-slate-700 ring-1 ring-slate-300 transition-colors hover:bg-white hover:text-slate-900 motion-reduce:transition-none ${FOCUS} ${className}`}
    >
      {paused ? (
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1" /><rect x="14" y="4.5" width="4" height="15" rx="1" /></svg>
      )}
    </button>
  )
}

// ===== 로그인 뒤 화면 공통 (design.md 3.9) =====
// 탭: 밑줄형. 둥근 알약·테두리 링을 쓰지 않아서 가로 스크롤 영역에서도 잘리지 않는다.
// items: [{ value, label, count? }]
// inCard: 흰 판 머리로 들어갈 때 (밑줄을 판 끝까지)
// 키보드: ← → 로 옆 탭, Home · End 로 처음 · 끝 탭 (고르면 바로 바뀜). Tab 키는 고른 탭 하나에만 멈춤
// idPrefix · panelId (선택): 넘기면 탭마다 id(`${idPrefix}-${값 || 'all'}`) + aria-controls → 판에 role="tabpanel" aria-labelledby 로 연결
const tabId = (idPrefix, v) => `${idPrefix}-${v || 'all'}`
export function Tabs({ items, value, onChange, label, inCard = false, idPrefix, panelId }) {
  const onKey = (e) => {
    const i = items.findIndex((t) => t.value === value)
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    const next = items[(n + items.length) % items.length]
    onChange(next.value)
    e.currentTarget.querySelector(`[data-tab="${next.value}"]`)?.focus()
  }
  return (
    <div className={`overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${inCard ? '' : '-mx-4 mb-5 px-4 sm:mx-0 sm:px-0'}`}>
      <div role="tablist" aria-label={label} onKeyDown={onKey} className={`flex w-max min-w-full gap-6 shadow-[inset_0_-1px_0_#e2e8f0] ${inCard ? 'px-4 sm:px-6' : ''}`}>
        {items.map((t) => {
          const on = t.value === value
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              data-tab={t.value}
              id={idPrefix ? tabId(idPrefix, t.value) : undefined}
              aria-controls={panelId}
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.value)}
              className={`relative shrink-0 whitespace-nowrap border-b-2 py-3 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                on ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.icon && <span className="mr-1.5 inline-flex align-[-2px]">{typeof t.icon === 'function' ? t.icon(on) : t.icon}</span>}
              {t.label}
              {t.count != null && <span className={`ml-1.5 tabular-nums ${on ? 'text-slate-900' : 'text-slate-600'}`}>{t.count}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// 흰 판: 8px 모서리 + 1px 괘선 (그림자·링 없음). 앱 화면은 6px · 8px만 (design.md 2.4)
export function Sheet({ as: Tag = 'section', title, right, className = '', bodyClassName = '', children }) {
  return (
    <Tag className={`rounded-lg border border-slate-200 bg-white ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          {title && <h2 className="text-[16px] font-bold text-slate-900">{title}</h2>}
          {right}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </Tag>
  )
}

// 앱 화면 제목 (24px, 설명 한 줄, 오른쪽 버튼)
// headingRef: 넘기면 h1 이 tabIndex -1 → 스크립트로 포커스를 옮길 수 있음 (PageHead 와 같음)
export function AppTitle({ title, desc, right, back, headingRef }) {
  return (
    <div className="mb-6">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={`text-[24px] font-bold tracking-[-0.01em] text-slate-900 ${headingRef ? `rounded-md ${FOCUS}` : ''}`}>{title}</h1>
          {desc && <p className="mt-1 text-[15px] text-slate-600">{desc}</p>}
        </div>
        {right}
      </div>
    </div>
  )
}
