import { FOCUS } from '../../../components/common/ui'
import { useRadioKeys } from '../../../components/common/useRadioKeys'

/*
 * 상태 거르기 단추 줄: 48px 네모 단추, 고른 것 = 먹색. 640px 미만은 한 줄로 두고 가로로 밂 (줄바꿈 없음)
 * 640px 미만은 화면 끝까지 흰 띠 + 아래 2px 먹색 선 (요청 찾기 거르기 줄과 같음)
 * kind: 키보드 · 역할은 화면이 지금까지 쓰던 것 그대로
 *   radio — ui.jsx Segment 와 같음 (role=radiogroup · radio, useRadioKeys: 화살표 · Home · End 로 바로 고름)
 *   tab   — ui.jsx Tabs 와 같음 (role=tablist · tab, ← → · Home · End 로 바로 고름, Tab 키는 고른 탭에만)
 * options: [{ value, label }]
 */
const ITEM = `inline-flex h-12 shrink-0 items-center whitespace-nowrap rounded-none border border-neutral-900 px-[18px] text-[16px] leading-6 transition-colors motion-reduce:transition-none ${FOCUS}`
const ON = 'bg-neutral-900 font-extrabold text-white'
const OFF = 'bg-white font-bold text-neutral-900 hover:bg-neutral-100'
const WRAP = '-mx-4 overflow-x-auto overflow-y-hidden border-b-2 border-neutral-900 bg-white px-4 py-3 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 [&::-webkit-scrollbar]:hidden'
const ROW = 'flex w-max gap-2 sm:w-auto sm:flex-wrap'

export default function FilterBar({ kind = 'radio', ...props }) {
  return kind === 'tab' ? <TabBar {...props} /> : <RadioBar {...props} />
}

function RadioBar({ options, value, onChange, labelledBy, className = '' }) {
  const { groupProps, itemProps } = useRadioKeys({ values: options.map((o) => o.value), value, onChange })
  return (
    <div className={`${WRAP} ${className}`}>
      <div role="radiogroup" aria-labelledby={labelledBy} {...groupProps} className={ROW}>
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} {...itemProps(i)} onClick={() => onChange(o.value)} className={`${ITEM} ${on ? ON : OFF}`}>
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TabBar({ options, value, onChange, label, className = '' }) {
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
            <button key={t.value} type="button" role="tab" data-tab={t.value} aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.value)} className={`${ITEM} ${on ? ON : OFF}`}>
              {t.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
