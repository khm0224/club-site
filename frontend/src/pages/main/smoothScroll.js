import { useEffect } from 'react'

/*
 * 메인 부드러운 스크롤 (토스식 관성): 휠을 직접 받아, 화면이 목표 위치를 조금씩 따라감 (한 프레임에 남은 거리의 LERP 만큼).
 * → 휠을 멈춰도 바로 서지 않고 살짝 미끄러지듯 흘러가다 섬.
 * - 마우스(정밀 포인터) 화면에서만. 터치 · 움직임 줄이기면 브라우저 기본 스크롤 그대로
 * - Ctrl + 휠(확대), 가로로 더 많이 미는 휠(카드 줄 옆으로 넘기기), 안쪽에 따로 스크롤되는 칸(드롭다운 목록 등)은 건드리지 않음
 * - 키보드 · 스크롤바 · 앵커처럼 다른 길로 움직이면 그 위치로 맞춰 놓고 끼어들지 않음
 * - scrollToSmooth(y): 섹션 맞춤 · 앵커 이동이 같은 느낌으로 옮길 때 씀 (부드러운 스크롤이 꺼져 있으면 브라우저 smooth)
 * - setScrollCeiling(y): 자동 재생 연출 중 아래로는 y 까지만 (휠 · 키보드 · 스크롤바 모두). null 이면 풂. 위로는 늘 자유
 */
const LERP = 0.12 // 클수록 휠을 더 빨리 따라감 (계속 굴릴 때 화면이 한 박자 늦는 느낌을 줄임)
let api = null
let ceiling = null
let enforce = null

export function setScrollCeiling(y) {
  ceiling = y
  if (y != null && !enforce) {
    // 휠 말고 다른 길(키보드 · 스크롤바 · 터치패드 관성)로 넘어가도 그 자리로 되돌림
    enforce = () => {
      if (ceiling != null && window.scrollY > ceiling + 1) {
        window.scrollTo(0, ceiling)
        api?.sync()
      }
    }
    window.addEventListener('scroll', enforce, { passive: true })
    enforce()
  } else if (y == null && enforce) {
    window.removeEventListener('scroll', enforce)
    enforce = null
  }
}

export function scrollToSmooth(y) {
  if (api) api.to(y)
  else {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' })
  }
}

/** 이 요소(또는 조상)가 휠 방향으로 스스로 더 스크롤할 수 있으면 true */
function innerScrollable(node, dy) {
  for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true
    }
  }
  return false
}

export function useSmoothScroll() {
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!fine.matches || reduce.matches) return undefined
    const root = document.documentElement
    // 브라우저 smooth 와 겹치지 않게 (index.css 의 html scroll-behavior: smooth)
    const prevBehavior = root.style.scrollBehavior
    root.style.scrollBehavior = 'auto'

    let current = window.scrollY
    let target = current
    let raf = 0
    const max = () => root.scrollHeight - window.innerHeight
    const clamp = (y) => Math.max(0, Math.min(max(), ceiling ?? Infinity, y))
    const loop = () => {
      current += (target - current) * LERP
      if (Math.abs(target - current) < 0.4) current = target
      window.scrollTo(0, current)
      raf = current === target ? 0 : requestAnimationFrame(loop)
    }
    const start = () => { if (!raf) raf = requestAnimationFrame(loop) }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }

    const onWheel = (e) => {
      if (e.ctrlKey || e.defaultPrevented) return
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1)
      if (!dy || innerScrollable(e.target, dy)) return
      e.preventDefault()
      if (!raf) current = target = window.scrollY
      target = clamp(target + dy)
      start()
    }
    // 다른 길로 움직였으면(키보드 · 스크롤바 · 앵커) 그 자리로 맞춤
    const onScroll = () => {
      if (!raf) current = target = window.scrollY
      else if (Math.abs(window.scrollY - Math.round(current)) > 3) { stop(); current = target = window.scrollY }
    }
    const onKey = () => { if (raf) { stop(); current = target = window.scrollY } }

    api = {
      to: (y) => { current = window.scrollY; target = clamp(y); start() },
      sync: () => { stop(); current = target = window.scrollY },
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onKey)
    return () => {
      stop()
      api = null
      root.style.scrollBehavior = prevBehavior
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onKey)
    }
  }, [])
}
