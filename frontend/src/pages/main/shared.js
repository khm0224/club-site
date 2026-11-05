import { useEffect, useRef, useState } from 'react'
import { FOCUS } from '../../components/common/ui'

// 메인 여러 구간이 같이 쓰는 값 · 훅 (MainPage 에서 나눠 옴)
// 백엔드 FeeCalculator.java 상수와 같은 값. 바뀌면 같이 고칩니다.
export const FEE = { base: 50000, perKm: 1500, perTon: 20000 }

export const TONNAGE_OPTIONS = ['1', '2.5', '5'].map((t) => ({ value: t, label: `${t}톤` }))

export const BTN = `inline-flex items-center justify-center rounded-xl font-semibold transition-colors motion-reduce:transition-none ${FOCUS}`

export const WRAP = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'

export const ease = (t) => 1 - (1 - t) ** 3

/** 숫자가 이전 값에서 새 값으로 부드럽게 바뀜 */
export function useCountTo(value, ms = 650) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now) => {
      const k = Math.min(1, (now - start) / ms)
      const v = Math.round((a + (value - a) * (1 - (1 - k) ** 3)) / 100) * 100
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
    }
  }, [value, ms])
  return shown
}
