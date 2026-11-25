import { useLayoutEffect, useRef } from 'react'
import { FOCUS, FOCUS_IN } from '../common/ui'
import { useRadioKeys } from '../common/useRadioKeys'
import { Tick } from './OfficeParts'

/*
 * 화주 사무용 거르기 2가지 (요청 목록)
 * - UnderlineTabs: 상태 밑줄 탭 + 건수 알약. 키보드는 공통 Tabs 와 같음 (← → Home End, 고른 탭에만 Tab 멈춤)
 *   첫 탭은 왼쪽 여백 없이 화면 제목과 같은 선에서 시작. 밑줄은 글자(이름 + 건수) 폭만
 *   밑줄은 요소 하나를 transform(translateX · scaleX) 으로 옮김 → 고른 칸으로 미끄러짐 (200ms)
 * - PeriodSegment: 붙은 단추 묶음 (radiogroup). 칸 폭이 같아 흰 칸 하나가 translateX 로만 미끄러짐
 */
const SLIDE = 'transition-transform duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none'

const tabId = (idPrefix, v) => `${idPrefix}-${v || 'all'}`

/** items: [{ value, label, count?, bad? }] */
export function UnderlineTabs({ items, value, onChange, label, idPrefix, panelId }) {
  const listRef = useRef(null)
  const barRef = useRef(null)
  const placed = useRef(false)

  // 고른 탭 아래로 밑줄을 옮김. 처음 한 번은 움직임 없이 바로 그 자리 (건수가 들어와 폭이 바뀌어도 따라감)
  useLayoutEffect(() => {
    const list = listRef.current
    const bar = barRef.current
    if (!list || !bar) return
    const place = () => {
      // 밑줄은 단추 여백을 뺀 글자(이름 + 건수) 폭에만. 첫 탭은 왼쪽 여백이 없어 제목 왼쪽 끝과 글자 · 밑줄이 맞음
      const text = list.querySelector('[aria-selected="true"] [data-tab-text]')
      if (!text) return
      const first = !placed.current
      if (first) bar.style.transition = 'none'
      bar.style.transform = `translateX(${text.offsetLeft}px) scaleX(${text.offsetWidth})`
      if (first) {
        void bar.offsetWidth
        bar.style.transition = ''
        placed.current = true
      }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(list)
    for (const b of list.querySelectorAll('[role="tab"]')) ro.observe(b)
    return () => ro.disconnect()
  }, [value, items])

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
    <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKey} className="relative flex w-max min-w-full gap-1 shadow-[inset_0_-1px_0_#E5E7EB]">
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
              className={`inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-t-md px-3 text-[15px] first:pl-0 font-semibold transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none ${FOCUS_IN} ${on ? 'text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <span data-tab-text className="inline-flex items-center gap-2">
              {t.label}
              {t.count != null && (
                <span className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-[7px] text-[14px] font-semibold tabular-nums leading-5 ${t.bad ? 'bg-red-50 text-red-700' : t.hot ? 'bg-amber-100 text-amber-900' : on ? 'bg-indigo-50 text-indigo-700' : 'bg-gray-100 text-gray-600'}`}>
                  <Tick value={t.count} />
                  {t.bad && <span className="sr-only">, 상차 시각이 지난 요청 있음</span>}
                  {t.hot && <span className="sr-only">건, 처리할 일</span>}
                </span>
              )}
              </span>
            </button>
          )
        })}
        <span ref={barRef} aria-hidden="true" className={`pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-indigo-700 ${SLIDE}`} />
      </div>
    </div>
  )
}

/** options: [{ value, label }] — 칸 폭이 같음 */
export function PeriodSegment({ label, value, onChange, options }) {
  const { groupProps, itemProps } = useRadioKeys({ values: options.map((o) => o.value), value, onChange })
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div role="radiogroup" aria-label={label} {...groupProps} className="relative grid auto-cols-fr grid-flow-col rounded-[10px] bg-gray-100 p-0.5">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0.5 left-0.5 rounded-lg bg-white shadow-[0_1px_2px_rgba(16,24,40,0.1)] ${SLIDE}`}
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            {...itemProps(i)}
            onClick={() => onChange(o.value)}
            className={`relative z-[1] h-10 whitespace-nowrap rounded-lg px-3.5 text-[15px] font-semibold transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none ${FOCUS} ${on ? 'text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
