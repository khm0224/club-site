import { FOCUS } from './ui'
import { useRadioKeys } from './useRadioKeys'

// 보기 방식 버튼 [카드 | 목록] (기사 요청 찾기 · 화주 요청 목록에서 같이 씀). order 로 순서만 바꿈
// 키보드: Tab 한 번에 묶음으로, ←→ 로 바로 바꿈 (저장 요청 없이 주소만 바뀌므로 옮기면 바로 고름)
const VIEWS = {
  card: { label: '카드', d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  list: { label: '목록', d: 'M4 6h16M4 12h16M4 18h16' },
}

export default function ViewSwitch({ value, onChange, order = ['card', 'list'] }) {
  const { groupProps, itemProps } = useRadioKeys({ values: order, value, onChange })
  return (
    <div role="radiogroup" aria-label="보기 방식" className="inline-flex rounded-lg bg-slate-100 p-1" {...groupProps}>
      {order.map((v, i) => {
        const on = v === value
        return (
          <button key={v} type="button" role="radio" aria-checked={on} onClick={() => onChange(v)} {...itemProps(i)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[14px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={VIEWS[v].d} /></svg>
            {VIEWS[v].label}
          </button>
        )
      })}
    </div>
  )
}
