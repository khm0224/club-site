import { useEffect, useRef, useState } from 'react'
import { LogoMark } from '../../components/common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { useDesktop } from './shared'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
/*
 * 마지막 장면 (기사님 → 운송장 사이): 화면이 검게 바뀌고 "화물"과 "잇다"가 양 끝에 떠 있다가,
 * 둘 사이로 운송 경로 선이 그어지며 점(화물)이 달려가고 → 선이 당겨지듯 두 단어가 붙어 "화물잇다" →
 * 달려온 점이 왼쪽으로 날아가 로고 심볼이 되고 → 한 줄 소개 → 다시 밝아지며 운송장(#start)으로.
 * PC(1024px~): 섹션 세 화면 길이, 안쪽 한 화면이 붙어 있는 동안 스크롤한 만큼 진행 (되감기도 됨)
 *   섹션 맞춤은 로고가 다 만들어진 자리(LOGO_AT)에만 멈출 자리를 둠 (data-snap-at)
 * 휴대폰 · 태블릿 · 움직임 줄이기: 연출 없이 어두운 띠 위에 완성된 로고 + 한 줄 소개
 */

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const seg = (p, a, b) => clamp01((p - a) / (b - a))
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const mix = (a, b, t) => a + (b - a) * t

const FONT = 76 // 글자 크기(px)
const ICON = 112 // 로고 심볼 크기(px)
const GAP = 24 // 심볼과 글자 사이
const LOGO_AT = 0.84 // 로고가 다 만들어진 자리 (스크롤 비율)
const TAG = '화주와 기사님을 잇다'
const DARK = 'var(--color-slate-950)'
const LIGHT = 'var(--color-peach-50)'

export default function BrandFinale() {
  const reduce = useReducedMotion()
  const desk = useDesktop()
  const live = desk && !reduce
  const secRef = useRef(null)
  const w1Ref = useRef(null)
  const w2Ref = useRef(null)
  const [p, setP] = useState(0)
  const [box, setBox] = useState({ w: 1440, h: 900, w1: 150, w2: 150 })

  useEffect(() => {
    if (!live) return undefined
    let raf = 0
    const read = () => {
      raf = 0
      const el = secRef.current
      if (!el) return
      const range = el.offsetHeight - window.innerHeight
      setP(range > 0 ? clamp01(-el.getBoundingClientRect().top / range) : 0)
    }
    const measure = () => {
      setBox({ w: window.innerWidth, h: window.innerHeight, w1: w1Ref.current?.offsetWidth || 150, w2: w2Ref.current?.offsetWidth || 150 })
      read()
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(read) }
    raf = requestAnimationFrame(measure)
    document.fonts?.ready.then(measure)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', measure) }
  }, [live])

  if (!live) {
    return (
      <section id="brand" data-tone="dark" className="py-40 text-white" style={{ background: `linear-gradient(${LIGHT}, ${DARK} 22%, ${DARK} 78%, ${LIGHT})` }}>
        <div className="flex flex-col items-center gap-5 px-4 text-center">
          <h2 className="flex items-center gap-3 text-[44px] font-extrabold tracking-tight sm:text-[60px]">
            <LogoMark className="h-14 w-14 shrink-0 sm:h-20 sm:w-20" />
            화물잇다
          </h2>
          <p className="text-[20px] font-semibold text-white/70">{TAG}</p>
        </div>
      </section>
    )
  }

  // ── 스크롤 비율 p 로 모든 자리 계산 ──
  const { w, h, w1, w2 } = box
  const cx = w / 2
  const cy = h / 2 + 12
  const D = Math.min(w * 0.34, 560) // 처음 두 단어가 가운데에서 떨어진 거리

  const bg = seg(p, 0, 0.12) * (1 - seg(p, 0.93, 1)) // 0 = 밝음(peach-50), 1 = 검정
  const fadeOut = 1 - seg(p, 0.88, 0.94) // 다시 밝아지기 직전 글이 먼저 빠짐
  const wordsIn = ease(seg(p, 0.1, 0.22))
  const draw = ease(seg(p, 0.25, 0.55)) // 경로 선 그리기
  const join = ease(seg(p, 0.58, 0.72)) // 두 단어가 붙음
  const fly = ease(seg(p, 0.7, 0.8)) // 점이 날아가 심볼이 됨
  const tagIn = ease(seg(p, 0.78, LOGO_AT))

  // 단어 자리: 처음(양 끝) → 끝(심볼 + 화물잇다 한 덩어리가 가운데)
  const L = cx - (ICON + GAP + w1 + w2) / 2
  const x1 = mix(cx - D - w1, L + ICON + GAP, join)
  const x2 = mix(cx + D, L + ICON + GAP + w1, join)
  // 경로 양 끝: 단어 바로 옆 (단어와 함께 당겨짐)
  const ax = x1 + w1 + 22
  const bx = x2 - 22
  const runX = mix(ax, bx, draw)
  // 달려온 점 → 심볼 가운데로 포물선 비행
  const iconCx = L + ICON / 2
  const dotX = mix(runX, iconCx, fly)
  const dotY = cy - Math.sin(fly * Math.PI) * 90
  const dotOn = p > 0.25 && fly < 1

  const word = 'absolute left-0 top-0 whitespace-nowrap font-extrabold leading-none tracking-tight'
  const wordStyle = (x) => ({ fontSize: FONT, transform: `translate(${x}px, ${cy - FONT / 2 + (1 - wordsIn) * 24}px)`, opacity: wordsIn * fadeOut })

  return (
    <section ref={secRef} id="brand" data-snap-at={LOGO_AT} className="relative h-[300svh]" style={{ background: LIGHT }}>
      <h2 className="sr-only">화물잇다 · {TAG}</h2>
      <div
        aria-hidden="true"
        data-tone={bg > 0.5 ? 'dark' : undefined}
        className="sticky top-0 h-svh overflow-hidden text-white"
        style={{ background: `color-mix(in srgb, ${DARK} ${Math.round(bg * 100)}%, ${LIGHT})` }}
      >
        {/* 경로 선: 옅은 바탕 선 + 그려지는 선(킥 색) */}
        <svg className="absolute inset-0" width={w} height={h} style={{ opacity: wordsIn * (1 - join) * fadeOut }}>
          <line x1={ax} y1={cy} x2={bx} y2={cy} stroke="rgba(255,255,255,0.18)" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
          <line x1={ax} y1={cy} x2={runX} y2={cy} stroke="var(--color-peach-300)" strokeWidth="3" strokeLinecap="round" />
          <circle cx={ax} cy={cy} r="7" fill="none" stroke="white" strokeWidth="2.5" />
          <circle cx={bx} cy={cy} r="7" fill={draw >= 1 ? 'white' : 'none'} stroke="white" strokeWidth="2.5" />
        </svg>

        <span ref={w1Ref} className={word} style={wordStyle(x1)}>화물</span>
        <span ref={w2Ref} className={word} style={wordStyle(x2)}>잇다</span>

        {/* 달리는 점 (화물) */}
        {dotOn && (
          <span
            className="absolute left-0 top-0 h-4 w-4 rounded-full bg-peach-300 shadow-[0_0_24px_6px_rgba(255,176,142,0.45)]"
            style={{ transform: `translate(${dotX - 8}px, ${dotY - 8}px) scale(${1 + fly * 1.5})`, opacity: 1 - seg(p, 0.76, 0.8) }}
          />
        )}

        {/* 로고 심볼: 점이 도착하는 자리에서 커지며 나타남 */}
        <span
          className="absolute left-0 top-0"
          style={{ transform: `translate(${L}px, ${cy - ICON / 2}px) scale(${mix(0.2, 1, fly)})`, transformOrigin: '50% 50%', opacity: seg(p, 0.74, 0.8) * fadeOut }}
        >
          <LogoMark style={{ width: ICON, height: ICON, display: 'block' }} />
        </span>

        {/* 한 줄 소개 */}
        <p
          className="absolute left-0 top-0 w-full text-center text-[24px] font-semibold text-white/70"
          style={{ transform: `translateY(${cy + ICON / 2 + 28 + (1 - tagIn) * 16}px)`, opacity: tagIn * fadeOut }}
        >
          {TAG}
        </p>
      </div>
    </section>
  )
}
