import { useEffect } from 'react'
import { scrollToSmooth } from './smoothScroll'

/* 메인 스크롤 도우미 훅: 섹션 맞춤 · 같은 페이지 안 이동 (MainPage 에서 나눔) */

/** 한 화면 섹션 맞춤 (왜 화물잇다 ~ 운송장 · 바닥글, 이용 방법 스크롤 이야기는 data-snap-at 자리마다).
 * 약하게: 스크롤을 멈춘 자리가 섹션 맨 위(또는 화면보다 긴 섹션의 맨 아래)에서 화면 높이의 35% 안쪽일 때만 그 섹션 맨 위로 부드럽게 맞춤 (가까운 쪽, 방향 무관).
 *   그보다 멀면 멈춘 자리 그대로 둠 → 중간에 멈춰도 끌려가지 않고, 거의 맞춰 멈췄을 때만 살짝 정돈됨.
 *   멈춘 뒤 0.25초 더 기다렸다가 맞춤 (트랙패드 관성 끝에서 바로 당기지 않게).
 * 히어로는 맞추지 않고 자유롭게. 이용 방법(긴 스크롤 이야기)은 정해 둔 장면 자리(data-snap-at)에만 맞춤.
 * CSS scroll-snap(mandatory)을 쓰지 않는 까닭: 화면보다 긴 구간(첫 화면 · 이용 방법)과 섞이면 휠 한 칸으로는 다음 칸으로 못 넘어가고 제자리에 붙잡힘.
 * 휠 이벤트를 막지 않음(passive). 1024px 미만에서는 끔. 화면보다 긴 섹션은 맨 위 · 맨 아래 두 자리에 맞춤.
 * 움직임 줄이기면 바로 이동 */
const SNAP_RANGE = 0.35 // 이 거리(화면 높이 비율) 안에서 멈췄을 때만 맞춤
export function useSectionSnap() {
  useEffect(() => {
    const root = document.documentElement
    const hasEnd = 'onscrollend' in window
    let on = false
    let raf = 0
    let timer = 0
    const stages = () => [...document.querySelectorAll('[data-stage]')]
    const check = () => {
      raf = 0
      const st = stages()
      // 화면보다 긴 섹션이 있어도 끄지 않음 (그 섹션은 맨 위 · 맨 아래 두 자리에 맞춤)
      on = window.innerWidth >= 1024 && st.length > 0
      root.toggleAttribute('data-main-snap', on)
    }
    // 멈출 수 있는 자리: 섹션마다 맨 위(긴 섹션은 맨 아래도), 이용 방법 장면 자리, 바닥글 끝
    const stops = () => {
      const st = stages()
      const top = (el) => Math.round(el.getBoundingClientRect().top + window.scrollY)
      const first = top(st[0])
      const tall = st.filter((el) => el.offsetHeight > window.innerHeight + 1).map((el) => top(el) + el.offsetHeight - window.innerHeight)
      // 스크롤 연출 구간(data-snap-at="0.2,0.4"): 그 비율 자리마다 (이용 방법의 로고 완성 · 수락 완료 · 단계)
      const marks = [...document.querySelectorAll('[data-snap-at]')].flatMap((el) => el.dataset.snapAt.split(',').map((f) => top(el) + Math.round(Number(f) * (el.offsetHeight - window.innerHeight))))
      return [first - window.innerHeight, ...st.map(top), ...tall, ...marks, root.scrollHeight - window.innerHeight].sort((a, b) => a - b)
    }
    const settle = () => {
      timer = 0
      if (!on) return
      const y = window.scrollY
      const a = stops()
      if (y < a[0] + 1 || y > a[a.length - 1] - 1) return
      const target = a.reduce((best, v) => (Math.abs(v - y) < Math.abs(best - y) ? v : best), a[0])
      const gap = Math.abs(target - y)
      if (gap <= 2 || gap > window.innerHeight * SNAP_RANGE) return
      scrollToSmooth(target)
    }
    const onScroll = () => {
      clearTimeout(timer)
      if (!hasEnd) timer = setTimeout(settle, 400)
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(check) }
    check()
    const ro = new ResizeObserver(queue)
    stages().forEach((s) => ro.observe(s))
    window.addEventListener('resize', queue)
    window.addEventListener('scroll', onScroll, { passive: true })
    const onEnd = () => { clearTimeout(timer); timer = setTimeout(settle, 250) }
    if (hasEnd) window.addEventListener('scrollend', onEnd)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', queue)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('scrollend', onEnd)
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      root.removeAttribute('data-main-snap')
    }
  }, [])
}

/** 같은 페이지 안 이동(#fee 등): 멀리 떨어진 곳은 목적지 바로 앞까지 순간 이동한 뒤 짧게만 부드럽게 스크롤.
 * 그래야 중간의 긴 스크롤 이야기(이용 방법)를 끝까지 다 지나가며 기다리지 않음 (토스 방식). */
export function useQuickAnchorJump() {
  useEffect(() => {
    // 목적지 구간 맨 위가 화면 맨 위에 오도록 (아래로 가면 머리줄이 숨으니 0, 위로 가면 머리줄 높이만큼 비움)
    // 한 화면 섹션(data-stage)은 위 64px 을 머리줄 자리로 비워 두었으므로 위로 갈 때도 섹션 맨 위를 화면 맨 위에 맞춤
    // 긴 스크롤 이야기(data-anchor-at="4.85")는 섹션 맨 위가 아니라 그 화면 수만큼 내려간 자리로 (이용 방법: 맨 위는 아직 빈 화면이라 제목이 보이는 자리)
    const targetY = (el) => {
      const top = window.scrollY + el.getBoundingClientRect().top
      const at = Number(el.dataset.anchorAt || 0)
      if (at) return Math.round(top + at * window.innerHeight)
      const header = top < window.scrollY && !el.hasAttribute('data-stage') ? (document.querySelector('header')?.offsetHeight ?? 64) : 0
      return Math.max(0, Math.round(top - header))
    }
    let fix
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target.closest?.('a[href^="#"]')
      if (!a) return
      const id = a.getAttribute('href').slice(1)
      const el = id && document.getElementById(id)
      if (!el) return
      e.preventDefault()
      // 바로가기로 건너뛰는 중이라는 표시 (이용 방법의 자동 재생 연출은 건너뛰어 온 경우 재생하지 않음)
      document.documentElement.dataset.anchorJump = String(Date.now())
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const vh = window.innerHeight
      const goal = targetY(el)
      const dist = goal - window.scrollY
      if (!reduce && Math.abs(dist) > vh * 1.2) {
        // 목적지 한 화면 반 앞(위로 갈 땐 뒤)까지 바로 이동
        window.scrollTo({ top: goal - Math.sign(dist) * vh * 0.6, behavior: 'instant' })
      }
      if (reduce) window.scrollTo({ top: goal, behavior: 'auto' })
      else scrollToSmooth(goal)
      // 가는 도중 아래쪽 구간(따로 불러오는 요금 계산 · 기사 데모)이 그려져 위치가 밀리면 도착 후 한 번 맞춤
      clearTimeout(fix)
      fix = setTimeout(() => {
        const again = targetY(el)
        if (Math.abs(again - window.scrollY) > 4) window.scrollTo({ top: again, behavior: 'auto' })
      }, reduce ? 50 : 900)
      history.replaceState(null, '', `#${id}`)
      if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    }
    document.addEventListener('click', onClick)
    return () => { document.removeEventListener('click', onClick); clearTimeout(fix) }
  }, [])
}
