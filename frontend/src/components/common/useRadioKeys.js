import { useState } from 'react'

// ===== 라디오 묶음 키보드 (WAI-ARIA radio 묶음) =====
// Tab 한 번에 묶음으로 들어오고(탭 순서엔 버튼 하나만), ←↑ / →↓ · Home · End 로 이동 (끝에서 처음으로 돌아감)
// 기본: 옮기면 바로 고름 / manual: 포커스만 옮기고 Space · Enter 로 고름 (고르는 즉시 저장 요청이 가는 곳)
// 쓰는 법: 묶음에 {...groupProps}, i번째 버튼에 {...itemProps(i)}
export function useRadioKeys({ values, value, onChange, manual = false }) {
  const [focusIdx, setFocusIdx] = useState(null) // manual: 지금 포커스가 머무는 버튼 (묶음 밖으로 나가면 null → 고른 버튼으로)
  const sel = values.indexOf(value)
  const stop = manual && focusIdx != null ? focusIdx : Math.max(0, sel)
  const groupProps = {
    onKeyDown: (e) => {
      const btns = [...e.currentTarget.querySelectorAll('[role="radio"]')]
      const i = btns.indexOf(document.activeElement)
      const n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: btns.length - 1 }[e.key]
      if (i < 0 || n === undefined) return
      e.preventDefault()
      const next = (n + btns.length) % btns.length
      btns[next].focus()
      if (manual) setFocusIdx(next)
      else if (values[next] !== value) onChange(values[next])
    },
    onBlur: manual ? (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocusIdx(null) } : undefined,
  }
  const itemProps = (i) => ({ tabIndex: i === stop ? 0 : -1, onFocus: manual ? () => setFocusIdx(i) : undefined })
  return { groupProps, itemProps }
}
