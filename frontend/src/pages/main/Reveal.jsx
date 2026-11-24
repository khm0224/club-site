import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'

/** 화면에 들어올 때마다 나타남 (토스식).
 * 아래로 스크롤해 들어오면 아래에서 올라오고, 위로 스크롤해 다시 들어오면 위에서 내려온다.
 * 화면 밖으로 완전히 나가면 다시 숨겨 두었다가 다음에 들어올 때 또 재생. 움직임 줄이기면 항상 보임 */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [state, setState] = useState('below') // 'in' | 'below' | 'above'

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setState('in')
        else setState(e.boundingClientRect.top < 0 ? 'above' : 'below')
      },
      { rootMargin: '-6% 0px -6% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  const visible = reduce || state === 'in'
  const off = state === 'above' ? '-translate-y-6 opacity-0' : 'translate-y-6 opacity-0'
  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: visible && !reduce ? `${delay}ms` : undefined }}
      className={`transition-[opacity,translate] duration-700 ease-out motion-reduce:transition-none ${visible ? 'translate-y-0 opacity-100' : off} ${className}`}
    >
      {children}
    </Tag>
  )
}
