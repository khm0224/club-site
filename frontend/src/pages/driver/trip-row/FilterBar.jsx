import { Link } from 'react-router-dom'
import { FOCUS } from '../../../components/common/ui'
import { useRadioKeys } from '../../../components/common/useRadioKeys'

/*
 * 상태 거르기 단추 줄: 48px 네모 단추, 고른 것 = 먹색. 640px 미만은 한 줄로 두고 가로로 밂 (줄바꿈 없음)
 * 640px 미만은 화면 끝까지 흰 띠 + 아래 2px 먹색 선 (요청 찾기 거르기 줄과 같음)
 * kind: 키보드 · 역할은 화면이 지금까지 쓰던 것 그대로
 *   radio — ui.jsx Segment 와 같음 (role=radiogroup · radio, useRadioKeys: 화살표 · Home · End 로 바로 고름)
 *   tab   — ui.jsx Tabs 와 같음 (role=tablist · tab, ← → · Home · End 로 바로 고름, Tab 키는 고른 탭에만)
 *   link  — 다른 화면으로 가는 링크 줄 (nav · aria-current="page"). options 의 value = 주소, value = 지금 주소. 키보드는 보통 링크처럼 Tab
 * options: [{ value, label, count? }]  (count: 탭 글자 뒤 건수, ui.jsx Tabs 와 같음)
 * 고를 수 있게 더한 것 (없으면 지금 그대로):
 *   radio — manual(방향키는 포커스만, Space · Enter 로 고름: 고르는 즉시 저장 요청이 가는 곳) · disabled(저장 중: aria-disabled, 고르기만 막음)
 *           inline(목록 줄 안: 화면 끝까지 흰 띠 없이, 휴대폰은 같은 폭 칸으로 한 줄)
 *   tab   — idPrefix · panelId(ui.jsx Tabs 와 같은 id `${idPrefix}-${값}` + aria-controls → 판의 role="tabpanel" aria-labelledby 로 연결)
 */
const ITEM_BASE = `inline-flex h-12 shrink-0 items-center whitespace-nowrap rounded-none border border-neutral-900 text-[16px] leading-6 transition-colors motion-reduce:transition-none ${FOCUS}`
const ITEM = `${ITEM_BASE} px-[18px]`
const ON = 'bg-neutral-900 font-extrabold text-white'
const OFF = 'bg-white font-bold text-neutral-900 hover:bg-neutral-100'
const WRAP = '-mx-4 overflow-x-auto overflow-y-hidden border-b-2 border-neutral-900 bg-white px-4 py-3 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 [&::-webkit-scrollbar]:hidden'
const ROW = 'flex w-max gap-2 sm:w-auto sm:flex-wrap'
const ROW_INLINE = 'grid auto-cols-fr grid-flow-col gap-2 sm:flex sm:flex-wrap'
const OFF_DISABLED = 'border-neutral-300 bg-white font-bold text-neutral-500'
const ON_DISABLED = 'border-neutral-300 bg-neutral-300 font-extrabold text-neutral-700'

export default function FilterBar({ kind = 'radio', ...props }) {
  if (kind === 'link') return <LinkBar {...props} />
  return kind === 'tab' ? <TabBar {...props} /> : <RadioBar {...props} />
}

function RadioBar({ options, value, onChange, labelledBy, manual = false, disabled = false, inline = false, className = '' }) {
  const pick = disabled ? () => {} : onChange
  const { groupProps, itemProps } = useRadioKeys({ values: options.map((o) => o.value), value, onChange: pick, manual })
  const look = (on) => (disabled ? (on ? ON_DISABLED : OFF_DISABLED) : on ? ON : OFF)
  return (
    <div className={`${inline ? '' : WRAP} ${className}`}>
      <div role="radiogroup" aria-labelledby={labelledBy} aria-disabled={disabled || undefined} {...groupProps} className={inline ? ROW_INLINE : ROW}>
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} aria-disabled={disabled || undefined} {...itemProps(i)} onClick={() => pick(o.value)}
              className={`${inline ? `${ITEM_BASE} justify-center px-2 sm:px-[18px]` : ITEM} ${look(on)}`}>
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TabBar({ options, value, onChange, label, idPrefix, panelId, className = '' }) {
  const onKey = (e) => {
    const i = options.findIndex((t) => t.value === value)
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: options.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    const next = options[(n + options.length) % options.length]
    onChange(next.value)
    e.currentTarget.querySelector(`[data-tab="${next.value}"]`)?.focus()
  }
  return (
    <div className={`${WRAP} ${className}`}>
      <div role="tablist" aria-label={label} onKeyDown={onKey} className={ROW}>
        {options.map((t) => {
          const on = t.value === value
          return (
            <button key={t.value} type="button" role="tab" data-tab={t.value} id={idPrefix ? `${idPrefix}-${t.value || 'all'}` : undefined} aria-controls={panelId}
              aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.value)} className={`${ITEM} ${on ? ON : OFF}`}>
              {t.label}
              {t.count != null && <span className="ml-1.5 tabular-nums">{t.count}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function LinkBar({ options, value, label, className = '' }) {
  return (
    <nav aria-label={label} className={`${WRAP} ${className}`}>
      <ul className={ROW}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <li key={o.value} className="flex">
              <Link to={o.value} aria-current={on ? 'page' : undefined} className={`${ITEM} ${on ? ON : OFF}`}>{o.label}</Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
