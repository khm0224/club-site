import { useEffect, useId, useRef, useState } from 'react'
// 공통 UI 조각 — 모든 화면이 이걸 가져다 씁니다. (모양을 바꿀 땐 여기만 고치면 됩니다)
import { SHIPMENT_STATUS, DISPATCH_STATUS, VEHICLE_STATUS } from '../../utils/format'

// 로고: 둥근 사각형 안에 화물차를 비워 낸 심볼(화물잇다 트럭 링크) + 글자. 색은 브랜드 잉크(indigo-700)
export function Logo({ light = false }) {
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-tight">
      <svg viewBox="0 0 1024 1019.827" className={`h-8 w-8 shrink-0 ${light ? 'text-white' : 'text-indigo-700'}`} fill="currentColor" fillRule="evenodd" aria-hidden="true">
        <path d="M 864.853 0 L 159.147 0 C 71.253 0 0 71.253 0 159.147 L 0 860.68 C 0 948.575 71.253 1019.827 159.147 1019.827 L 864.853 1019.827 C 952.747 1019.827 1024 948.575 1024 860.68 L 1024 159.147 C 1024 71.253 952.747 0 864.853 0 Z M 120.578 638.933 L 120.578 234.287 L 596.398 234.287 L 596.398 546.343 C 573.404 571.873 560.009 604.608 558.511 638.933 L 467.115 638.933 C 463.642 559.8 398.476 497.431 319.267 497.431 C 240.057 497.431 174.891 559.8 171.418 638.933 L 120.578 638.933 Z M 615.584 234.287 L 615.584 528.506 C 659.292 494.56 718.287 487.837 768.512 511.079 C 818.737 534.321 851.797 583.644 854.21 638.933 L 901.041 638.933 L 901.041 411.717 L 774.16 284.836 L 638.738 284.836 L 638.738 234.287 L 615.584 234.287 Z M 835.092 645.386 C 835.092 574.289 777.457 516.654 706.36 516.654 C 635.264 516.654 577.629 574.289 577.629 645.386 C 577.629 716.482 635.264 774.117 706.36 774.117 C 777.457 774.117 835.092 716.482 835.092 645.386 Z M 319.267 516.69 C 390.363 516.69 447.998 574.325 447.998 645.422 C 447.998 716.518 390.363 774.153 319.267 774.153 C 248.17 774.153 190.535 716.518 190.535 645.422 C 190.535 574.325 248.17 516.69 319.267 516.69 Z" />
        <path d="M 862.196 431.606 L 755.516 324.926 L 662.902 324.926 L 662.902 431.606 L 862.196 431.606 Z" />
        <path d="M 362.418 645.422 C 362.418 630.005 354.194 615.759 340.843 608.051 C 327.491 600.342 311.042 600.342 297.691 608.051 C 284.339 615.759 276.115 630.005 276.115 645.422 C 276.115 660.838 284.339 675.084 297.691 682.793 C 311.042 690.501 327.491 690.501 340.843 682.793 C 354.194 675.084 362.418 660.838 362.418 645.422 Z" />
        <path d="M 727.936 608.015 C 741.287 615.724 749.512 629.969 749.512 645.386 C 749.512 660.802 741.287 675.048 727.936 682.756 C 714.585 690.464 698.136 690.464 684.785 682.756 C 671.434 675.048 663.209 660.802 663.209 645.386 C 663.209 629.969 671.434 615.724 684.785 608.015 C 698.136 600.307 714.585 600.307 727.936 608.015 Z" />
      </svg>
      <span className={light ? 'text-white' : 'text-slate-900'}>화물잇다</span>
    </span>
  )
}

export function Card({ className = '', children }) {
  return <div className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>{children}</div>
}

export function PageTitle({ title, desc, right }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
      </div>
      {right}
    </div>
  )
}

const BTN = {
  primary: 'bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900 disabled:bg-indigo-300',
  outline: 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:text-slate-300',
  danger: 'bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:text-rose-300',
  ghost: 'text-slate-600 hover:bg-slate-100',
}
// 키보드 포커스 표시 (버튼 · 링크 · 입력 공통)
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2'
const SIZE = {
  md: 'h-10 px-4 text-sm', // 앱 화면 기본
  lg: 'h-12 px-5 text-base', // 메인 · 폼 제출
}
export function Button({ variant = 'primary', size = 'md', className = '', ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 active:brightness-95 disabled:cursor-not-allowed ${SIZE[size]} ${BTN[variant]} ${className}`}
      {...props}
    />
  )
}

export function Field({ label, required, hint, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

const INPUT = 'w-full h-11 rounded-lg border border-slate-500 bg-white px-3.5 text-sm outline-none transition-colors motion-reduce:transition-none placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 disabled:bg-slate-50'
export const Input = (props) => <input className={INPUT} {...props} />
export const Textarea = (props) => <textarea className={`${INPUT} h-auto min-h-24 py-2.5`} {...props} />
export const Select = ({ children, ...props }) => <select className={INPUT} {...props}>{children}</select>

export function Badge({ map, value }) {
  const s = map[value] ?? { label: value, cls: 'bg-slate-100 text-slate-500 ring-slate-200' }
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s.cls}`}>{s.label}</span>
}
export const ShipmentBadge = ({ status }) => <Badge map={SHIPMENT_STATUS} value={status} />
export const DispatchBadge = ({ status }) => <Badge map={DISPATCH_STATUS} value={status} />
export const VehicleBadge = ({ status }) => <Badge map={VEHICLE_STATUS} value={status} />

export function Alert({ type = 'error', children }) {
  if (!children) return null
  const cls = type === 'error' ? 'bg-rose-50 text-rose-700 ring-rose-200' : type === 'info' ? 'bg-indigo-50 text-indigo-700 ring-indigo-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  return <div className={`rounded-lg px-4 py-3 text-sm ring-1 ${cls}`}>{children}</div>
}

export function Empty({ title, desc, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 7h13v10H3zM16 10h4l1 3v4h-5" /></svg>
      </div>
      <p className="font-semibold text-slate-700">{title}</p>
      {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Loading() {
  return <div className="py-16 text-center text-sm text-slate-500">불러오는 중…</div>
}

// PageResponse { page(1부터), totalPages, hasNext }
export function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
  return (
    <div className="mt-6 flex justify-center gap-1">
      <Button variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>이전</Button>
      {pages.map((p) => (
        <button key={p} onClick={() => onChange(p)} className={`h-10 w-10 rounded-lg text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${p === page ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{p}</button>
      ))}
      <Button variant="ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>다음</Button>
    </div>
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

export function InfoRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-800">{children ?? '-'}</span>
    </div>
  )
}

// ===== 드롭다운 (브라우저 기본 select 대신 — 목록 모양까지 디자인 통일) =====
// options: [{ value, label }]. 키보드: ↑↓ 이동, Enter/Space 선택, Esc 닫기
export function Dropdown({ id, value, onChange, options, labelledBy, className = '', buttonClassName = '' }) {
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
        aria-controls={`${id}-list`}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-2 text-left outline-none ${buttonClassName}`}
      >
        <span className="truncate">{selected?.label}</span>
        <svg viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute left-0 top-full z-30 mt-2 min-w-full overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)]">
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
                className={`flex cursor-pointer items-center justify-between gap-6 whitespace-nowrap px-4 py-2.5 text-base ${i === active ? 'bg-slate-100' : ''} ${isSel ? 'font-semibold text-indigo-700' : 'text-slate-800'}`}
              >
                {o.label}
                {isSel && <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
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
export function Segment({ label, labelledBy, value, onChange, options, className = '' }) {
  const id = useId()
  return (
    <div className={className}>
      {label && <p id={id} className="text-[15px] font-semibold text-slate-700">{label}</p>}
      <div role="radiogroup" aria-labelledby={label ? id : labelledBy} className={`${label ? 'mt-2 ' : ''}grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-300`}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={`h-10 whitespace-nowrap rounded-lg px-1 text-[14px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                on ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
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
export function PauseToggle({ paused, onToggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={paused ? '움직임 다시 재생' : '움직임 멈추기'}
      title={paused ? '움직임 다시 재생' : '움직임 멈추기'}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/95 text-slate-700 ring-1 ring-slate-300 transition-colors hover:bg-white hover:text-slate-900 motion-reduce:transition-none ${FOCUS} ${className}`}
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
export function Tabs({ items, value, onChange, label }) {
  return (
    <div className="-mx-4 mb-5 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="flex gap-6">
        {items.map((t) => {
          const on = t.value === value
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(t.value)}
              className={`relative -mb-px shrink-0 whitespace-nowrap border-b-2 py-3 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                on ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
              {t.count != null && <span className={`ml-1.5 tabular-nums ${on ? 'text-slate-900' : 'text-slate-500'}`}>{t.count}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// 흰 판: 12px 모서리 + 1px 괘선 (그림자·링 없음)
export function Sheet({ as: Tag = 'section', title, right, className = '', bodyClassName = '', children }) {
  return (
    <Tag className={`rounded-xl border border-slate-200 bg-white ${className}`}>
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
export function AppTitle({ title, desc, right, back }) {
  return (
    <div className="mb-6">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold tracking-[-0.01em] text-slate-900">{title}</h1>
          {desc && <p className="mt-1 text-[15px] text-slate-600">{desc}</p>}
        </div>
        {right}
      </div>
    </div>
  )
}
