import { useEffect, useRef, useState } from 'react'

const mq = (q) => (typeof window !== 'undefined' ? window.matchMedia(q) : null)

/**
 * 한 바퀴 재생 타임라인 (0 → 1 한 방향).
 * - 마우스를 올리면 처음부터 재생, 이미 재생 중이면 그대로 이어감
 * - 마우스를 떼도 되돌리지 않고 남은 부분을 조금 빠르게 끝까지 재생 → 끝 장면 = 처음 장면이라 자연스럽게 원래대로
 * - 끝나면 t=0 으로 멈춤. 마우스 없는 기기는 화면에 들어올 때 한 번 재생. 움직임 줄이기면 재생 안 함
 * time: 재생 중 흐르는 초 (팬·눈처럼 계속 도는 효과용)
 */
export function useHoverTimeline(duration = 3600) {
  const [state, setState] = useState({ t: 0, time: 0 })
  const hovering = useRef(false)
  const running = useRef(false)
  const raf = useRef(0)
  const tRef = useRef(0)
  const timeRef = useRef(0)
  const ref = useRef(null)

  const start = () => {
    if (running.current || mq('(prefers-reduced-motion: reduce)')?.matches) return
    running.current = true
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(50, now - last)
      last = now
      const rate = hovering.current ? 1 : 1.7
      tRef.current += (dt / duration) * rate
      timeRef.current += dt / 1000
      if (tRef.current >= 1) {
        tRef.current = 0
        timeRef.current = 0
        running.current = false
        setState({ t: 0, time: 0 })
        return
      }
      setState({ t: tRef.current, time: timeRef.current })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }

  useEffect(() => {
    const el = ref.current
    if (!el || !mq('(hover: none)')?.matches) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        start()
        io.disconnect()
      }
    }, { threshold: 0.6 })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return [
    state,
    {
      ref,
      onPointerEnter: () => {
        hovering.current = true
        start()
      },
      onPointerLeave: () => {
        hovering.current = false
      },
    },
  ]
}
