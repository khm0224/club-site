import { useEffect, useRef, useState } from 'react'

/* ───────────── 왼쪽 섹션 내비 (토스식) ─────────────
 * 평소: 모든 선이 같은 길이(12px), 지금 섹션 선만 진하게
 * 마우스를 올리면: 마우스 높이 근처 선들이 살짝 길어져 굴곡이 생기고(멀수록 짧고 흐림) 마우스를 따라 부드럽게 움직임. 나가면 다시 같은 길이
 * 아이콘 + 이름은 마우스 · 키보드로 올렸을 때 가장 가까운 줄에만 (평소에는 선만). 누르면 이동. 어두운 섹션 위에서는 흰색. 1440px 이상 화면에서만 보임
 * 움직임은 transform(scaleX) · opacity 만. 움직임 줄이기면 바로 바뀜 */
const SECTIONS = [
  { id: 'top', label: '처음으로' },
  { id: 'why', label: '왜 화물잇다' },
  { id: 'how', label: '이용 방법' },
  { id: 'fee', label: '요금 안내' },
  { id: 'vehicle', label: '차량 안내' },
  { id: 'driver', label: '기사님' },
  { id: 'start', label: '시작하기' },
]

const WIDE_MQ = '(min-width: 1440px)'
const ROW = 18 // 줄 높이(px) = 선 사이 간격
const BAR = 32 // 선 최대 길이(px). 실제 길이는 scaleX
const BAR_MIN = 12
const SIGMA = 1.1 // 굴곡 폭 (줄 단위). 클수록 완만
const bend = (d) => Math.exp(-(d * d) / (2 * SIGMA * SIGMA)) // 0~1

export default function SideNav() {
  const [active, setActive] = useState('top')
  const [dark, setDark] = useState(false)
  const [hover, setHover] = useState(null) // 마우스 높이 (줄 단위 소수) · 없으면 null
  const raf = useRef(0)
  // 1440px 미만에서는 내비가 숨어 있으므로(hidden) 현재 구간 · 배경 색 계산을 아예 등록하지 않음
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_MQ).matches)
  useEffect(() => {
    const mq = window.matchMedia(WIDE_MQ)
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    if (!wide) return
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    // 판 없이 선만 (선 색으로 가독성). 내비 바로 뒤가 어두운 구간(data-tone="dark")인지 스크롤할 때마다 확인 → 마지막 운송장 · 바닥글 등 목록에 없는 구간에서도 맞는 색
    let frame = 0
    const check = () => {
      frame = 0
      const under = document.elementsFromPoint(8, window.innerHeight / 2).find((n) => !n.closest('[data-side-nav]'))
      setDark(!!under?.closest('[data-tone="dark"]'))
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check) }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [wide])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const activeIdx = Math.max(0, SECTIONS.findIndex((s) => s.id === active))
  const focus = hover ?? 0
  const labelIdx = Math.min(SECTIONS.length - 1, Math.max(0, Math.round(focus)))
  const onMove = (e) => {
    const top = e.currentTarget.getBoundingClientRect().top
    const y = (e.clientY - top) / ROW - 0.5
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => setHover(Math.min(SECTIONS.length - 1, Math.max(0, y))))
  }
  const onLeave = () => { cancelAnimationFrame(raf.current); setHover(null) }

  return (
    <nav
      data-side-nav
      aria-label="섹션 이동"
      className="fixed left-6 top-1/2 z-30 hidden -translate-y-1/2 min-[1440px]:block"
    >
      <ol className="flex flex-col" onPointerMove={onMove} onPointerLeave={onLeave}>
        {SECTIONS.map((s, i) => {
          const on = i === activeIdx
          // 평소(올리지 않음): 모든 선 같은 길이, 지금 섹션만 진하게. 올렸을 때만 마우스 높이 근처가 굴곡
          const g = hover == null ? 0 : bend(i - focus)
          const width = BAR_MIN + (BAR - BAR_MIN) * g
          const alpha = hover == null ? (on ? 1 : 0.3) : 0.3 + 0.7 * g
          const shown = hover != null && i === labelIdx // 이름은 마우스 · 키보드로 올렸을 때만
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={on ? 'location' : undefined}
                onFocus={() => setHover(i)}
                onBlur={onLeave}
                className="group/item flex items-center gap-2.5 rounded outline-none"
                style={{ height: ROW }}
              >
                <span aria-hidden="true" className="block h-[2px] shrink-0" style={{ width: BAR }}>
                  <span
                    className={`block h-full w-full origin-left rounded-full transition-[transform,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${dark ? 'bg-white' : 'bg-slate-900'}`}
                    style={{ transform: `scaleX(${width / BAR})`, opacity: alpha }}
                  />
                </span>
                <span
                  className={`flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none ${shown ? 'translate-x-0 opacity-100' : 'pointer-events-none -translate-x-1 opacity-0'} ${dark ? 'text-white' : 'text-slate-900'}`}
                >
                  <span className={dark ? 'text-white/60' : 'text-slate-500'}><NavParcel /></span>
                  {s.label}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/* 작은 선 아이콘 (currentColor, 눈에 덜 띄게) */
const navIco = { viewBox: '0 0 24 24', width: 15, height: 15, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const NavParcel = () => (
  <svg {...navIco}>
    <path d="M12 3l8 4v10l-8 4-8-4V7z" />
    <path d="M4 7l8 4 8-4M12 11v10M8 5l8 4" />
  </svg>
)
