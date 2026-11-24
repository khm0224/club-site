import { createElement, useEffect, useRef, useState } from 'react'
import { FOCUS } from '../../components/common/ui'

// 메인 여러 구간이 같이 쓰는 값 · 훅 (MainPage 에서 나눠 옴)
// FeeCalculator.java와 동기화 필요. 표시용 — 실제 요금은 estimate API(POST /api/requests/estimate)가 정한다.
// vehicle 키 = 백엔드 VehicleType enum 코드 (ver18: CARGO · BOX · WING_BODY · REFRIGERATED · FREEZER, BOX 할증은 P2-3 에서 정함).
// cargo 키는 화면용 묶음: COLD = 온도 CHILLED · FROZEN, FRAGILE = 취급 주의 파손 (백엔드 FeeCalculator 의 온도 · 파손 할증).
export const FEE = {
  base: 50000,
  perKm: 1500,
  perTon: 20000,
  vehicle: { CARGO: 0, BOX: 0, WING_BODY: 10000, REFRIGERATED: 30000, FREEZER: 30000 },
  cargo: { NORMAL: 0, COLD: 20000, FRAGILE: 15000 },
  // P4 2단계: 경유지 1곳당 · 긴급(기본 + 거리 − 왕복 할인 + 톤수의 %) · 왕복(거리 요금의 % 할인)
  stop: 20000,
  urgentPercent: 20,
  roundTripDiscountPercent: 20,
}

/**
 * FeeCalculator.java와 같은 공식 (표시용 예시 계산). 합계는 100원 단위 올림
 * 왕복의 경유지 1(실제 납품처)은 경유 할증 없음, 긴급은 차종 · 화물 할증에는 붙지 않음
 */
export function calcFee({ km, ton, vehicle = 'CARGO', cargo = 'NORMAL', stops = 0, urgent = false, roundTrip = false }) {
  const base = FEE.base
  const distance = Math.round(km * FEE.perKm)
  const tonnage = Math.round(Number(ton) * FEE.perTon)
  const vehicleFee = FEE.vehicle[vehicle] ?? 0
  const cargoFee = FEE.cargo[cargo] ?? 0
  const roundTripDiscount = roundTrip ? Math.round(distance * FEE.roundTripDiscountPercent / 100) : 0
  const stopFee = FEE.stop * Math.max(0, stops)
  const urgentFee = urgent ? Math.round((base + distance - roundTripDiscount + tonnage) * FEE.urgentPercent / 100) : 0
  const sum = base + distance + tonnage + vehicleFee + cargoFee + stopFee + urgentFee - roundTripDiscount
  return { base, distance, tonnage, vehicleFee, cargoFee, stopFee, urgentFee, roundTripDiscount, total: Math.ceil(sum / 100) * 100 }
}

export const TONNAGE_OPTIONS = ['1', '2.5', '5'].map((t) => ({ value: t, label: `${t}톤` }))

export const BTN = `inline-flex items-center justify-center rounded-xl font-semibold transition-colors motion-reduce:transition-none ${FOCUS}`

// 메인 화면 폭 (토스식으로 넓게): 1440px 판 + 안쪽 여백. 섹션 · 히어로 · 머리줄이 같은 폭을 씀
export const WIDE = 'max-w-[1440px]'
export const WRAP = `mx-auto w-full ${WIDE} px-4 sm:px-6 lg:px-10`

export const ease = (t) => 1 - (1 - t) ** 3

// 섹션 제목 · 설명 (진행 상황 ~ 운송장). 한 화면 맞춤은 Stage.jsx
// 섹션 머리 한 벌 (모든 섹션 같은 모양): 작은 남색 글(EYEBROW) → 큰 제목(H2) → 회색 설명(LEAD). 어두운 섹션은 EYEBROW_DARK
export const EYEBROW = 'text-[17px] font-semibold text-indigo-700'
export const EYEBROW_DARK = 'text-[17px] font-semibold text-indigo-300'
export const H2 = 'text-[32px] font-bold leading-[1.3] tracking-[-0.025em] text-balance lg:text-[42px] xl:text-[48px]'
export const LEAD = 'text-[17px] leading-relaxed text-slate-600 lg:text-[19px]'
// 섹션 안 행동 단추 한 벌: 주(남색) · 보조(옅은 회색). 높이 48 · 둥글기 12
export const CTA = `inline-flex h-12 shrink-0 items-center justify-center rounded-lg bg-indigo-700 px-6 text-[16px] font-semibold text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 motion-reduce:transition-none ${FOCUS}`
export const CTA_SUB = `inline-flex h-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 px-6 text-[16px] font-semibold text-slate-900 transition-colors hover:bg-slate-200 motion-reduce:transition-none ${FOCUS}`

/** 화면에 보이는지. once 면 처음 보인 뒤로는 계속 true */
export function useInView(ref, { threshold = 0.35, once = false } = {}) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setInView(true)
        if (once) io.disconnect()
      } else if (!once) setInView(false)
    }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold, once])
  return inView
}

/** 숫자가 0에서 올라감(start 가 켜질 때), 그 뒤엔 지금 보이는 값에서 새 값으로. 1원 단위 (요금 영수증 줄)
 * instant(움직임 줄이기)면 바로 값 */
export function useRoll(value, { ms = 450, start = true, instant = false } = {}) {
  const [shown, setShown] = useState(0)
  const prev = useRef(0)
  useEffect(() => {
    if (!start || instant) return undefined
    const a = prev.current
    const t0 = performance.now()
    let raf = 0
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / ms)
      const v = Math.round(a + (value - a) * ease(k))
      prev.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms, start, instant])
  return instant ? value : shown
}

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

/** 마무리 운송장 서명 (이 탭에만 남김). 서명했으면 그 시각(HH:MM), 아니면 null */
export const SIGNED_KEY = 'hwm-waybill-signed'
export function readSigned() {
  try { return sessionStorage.getItem(SIGNED_KEY) } catch { return null }
}

/** PC 폭(1024px 이상)인지. 메인 연출(첫 화면 상자 · 진행 상황 기기 · 자동 예시)은 PC 에서만, 휴대폰 · 태블릿은 정지 화면으로 */
export function useDesktop() {
  const q = '(min-width: 1024px)'
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const f = () => setOn(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return on
}

/** 토스식 바탕 세로선: 화면 폭 판(1440px)의 양쪽 끝에 옅은 선 두 줄 (PC만, 장식). 부모는 relative */
export function GridLines() {
  return createElement('span', {
    'aria-hidden': 'true',
    className: `pointer-events-none absolute inset-y-0 left-1/2 hidden w-full ${WIDE} -translate-x-1/2 border-x border-slate-900/[0.06] lg:block`,
  })
}

/**
 * 토스식 스크롤 이야기의 지금 단계 (0 ~ n-1). ref = steps 를 준 Stage 의 섹션 (PC에서 섹션 높이 = n × 화면)
 * 섹션 맨 위가 화면 맨 위에 온 뒤로 화면 높이만큼 내릴 때마다 한 단계. 반 화면 넘게 내리면 다음 단계
 * enabled = false 면 늘 0 (휴대폰 · 태블릿)
 */
export function useScrollStep(ref, n, enabled = true) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!enabled) return undefined
    let raf = 0
    const read = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const p = -el.getBoundingClientRect().top / window.innerHeight
      setStep(Math.max(0, Math.min(n - 1, Math.round(p))))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(read) }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [ref, n, enabled])
  return enabled ? step : 0
}

/** 스크롤 이야기의 k 번째 단계 자리로 이동 (왼쪽 목록을 눌렀을 때) */
export function stepTop(el, k) {
  return Math.round(el.getBoundingClientRect().top + window.scrollY + k * window.innerHeight)
}
