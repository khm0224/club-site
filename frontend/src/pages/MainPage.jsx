import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, PauseToggle } from '../components/common/ui'
import { estimateFee } from '../api/requestApi'
import TruckPhoto from '../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../components/trucks/truckImages'
import { useReducedMotion } from '../utils/useReducedMotion'
import ProgressPreview from '../components/landing/ProgressPreview'
import PublicHeader from '../components/layout/PublicHeader'
import { errorMessage } from '../api/axios'
import { VEHICLE_TYPES, won } from '../utils/format'
import { STATUS_TONE, statusLabel } from '../components/company/office'
import { TONNAGE_OPTIONS, BTN, WRAP, H2, LEAD, EYEBROW, CTA, calcFee, useCountTo, useDesktop, useInView, FEE } from './main/shared'
import Stage from './main/Stage'
import { IconCheckTiny, IconCheckSmall, IconAlert } from './main/icons'
import SiteFooter from './main/SiteFooter'
import HeroParcels from './main/HeroParcels'
import VehicleMatch from './main/VehicleMatch'
import ClosingWaybill from './main/ClosingWaybill'
import FeeHelp from './main/FeeHelp'
// 이용 방법(#how)은 왼쪽 섹션 내비가 처음부터 지켜봐야 해서 바로 불러옴
import ScrollFilm from './main/ScrollFilm'
// 화면 아래쪽 요금 계산 · 기사 폰 데모는 따로 받음 (첫 로딩을 가볍게, 감싸는 #fee · #driver 구간은 이 파일에 있음)
const FeePlayground = lazy(() => import('./main/FeePlayground'))
const DriverPreview = lazy(() => import('./main/DriverPreview'))

/*
 * 메인 (design.md 4.1)
 * 주 사용자: 사무실 PC로 들어오는 화주 담당자 → "얼마야? → 믿을 만해? → 어떻게 진행돼?" 순서로 답한다.
 * 보조 사용자: 휴대폰으로 들어오는 기사 → 아래쪽 기사 섹션에서 큰 글씨로.
 */

// 꾸밈 연출 (떠다니는 상자 · 요금 배경 점 격자): 디자인 기준 v2 에서 끔. 코드는 남겨 둠 → true 로 바꾸면 다시 켜짐
const SHOW_DECOR = false

const NAV = [
  { href: '#how', label: '이용 방법' },
  { href: '#fee', label: '요금 안내' },
  { href: '#vehicle', label: '차량 안내' },
  { href: '#progress', label: '진행 상황' },
  { href: '#driver', label: '기사님' },
]

export default function MainPage() {
  useQuickAnchorJump()
  useSectionSnap()
  const heroRef = useHeroExpand()
  return (
    <div className="main-v2 min-h-screen bg-white text-slate-900">
      <PublicHeader links={NAV} />
      <SideNav />

      {/* 첫 화면: 히어로가 화면 높이(헤더 제외)에 딱 맞게 끝남. 강점 네 가지는 바로 아래 "왜 화물잇다" 에서 */}
      {/* PC: 처음에는 양옆 · 아래 16px 띄운 둥근 판, 내리기 시작하면 화면 가득 (useHeroExpand, 토스식) */}
      <div id="top" ref={heroRef} className="flex min-h-[calc(100svh-4rem)] flex-col">
      {/* ① 히어로 + 요금 검색 */}
      {/* 배경: 떠다니는 작은 택배 상자 (마우스를 올려 두면 모여서 상차 · 하차 핀 → 배달, HeroParcels) */}
      <section className="relative isolate flex flex-1 items-center bg-page">
        {SHOW_DECOR && <HeroParcels />}
        <div className={`${WRAP} relative grid w-full items-center gap-x-10 gap-y-8 py-12 sm:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:py-10`}>
          {/* 휴대폰: 문구 → 요금 검색 → 그림 / PC: 문구 | 그림, 아래 요금 검색
              첫 화면은 Reveal 없이 처음부터 보이게 (첫 그림 · LCP가 JS를 기다리지 않게). 등장 연출은 아래 섹션부터 */}
          <div className="order-1">
            <p className={EYEBROW}>화주와 화물차 기사님을 바로 잇는 운송 서비스</p>
            <h1 className="mt-3 text-[40px] font-bold leading-[1.2] tracking-[-0.02em] sm:text-[52px] xl:text-[60px]">
              화물 요금,
              <br />
              전화 말고 바로 확인하세요
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl">
              거리 · 차종 · 톤수를 넣으면 요금이 바로 나와요. 요청을 올리면 지원한 기사님 중에서 골라 맡기고, 기사님이 수락하면 배차가 확정돼요.
            </p>
          </div>
          <div className="order-3 lg:order-2">
            <HeroArt />
          </div>
          <div className="order-2 lg:order-3 lg:col-span-2">
            <FareSearch />
          </div>
        </div>
      </section>


      </div>

      {/* ② 왜 화물잇다: 지금까지 vs 화물잇다에서 (강점 네 가지 → 아래 챕터로) */}
      <WhySection />

      {/* ③ 이용 방법: 스크롤하는 만큼 재생되는 영상 (이미지 시퀀스) */}
      <ScrollFilm />


      {/* ④ 요금 안내: 배경(옅은 점 격자 + 두 색 번짐) / 머리표 + 제목 줄(+ 요금 기준 도움말) / 큰 계산기 / 아래 공식 한 줄(원 그래프 색과 같은 점) */}
      <Stage id="fee" className="relative isolate overflow-hidden bg-page">
          {SHOW_DECOR && <FeeBackdrop />}
          {/* relative z-20: 도움말 판이 아래 계산기 위로 뜨게 (Reveal 마다 따로 쌓이므로) */}
          <Reveal className="relative z-20 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
            <div>
              <p className={EYEBROW}>01 · 요금</p>
              <h2 className={`${H2} mt-2`}>요금은 공식 하나로 정해져요</h2>
            </div>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-3 lg:justify-end">
              <p className={`${LEAD} max-w-[30rem]`}>협의나 흥정 없이, 같은 조건이면 누가 요청해도 같은 금액이에요.</p>
              <FeeHelp />
            </div>
          </Reveal>
          <Reveal delay={120} className="relative z-10 mt-6">
            <Suspense fallback={<div className="min-h-[520px]" aria-hidden="true" />}><FeePlayground /></Suspense>
          </Reveal>
          <Reveal delay={200} className="relative z-10 mt-5">
            <FeeFormula />
          </Reveal>
      </Stage>

      {/* ⑤ 차량 안내: 한 줄 설명 + 차종 5개(누르면 아래 예시가 바뀜) + 요청이 퍼지고 맞는 차만 지원 가능 */}
      <Stage id="vehicle" className="bg-page">
          <Reveal className="grid gap-3 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-16">
            <div>
              <p className={EYEBROW}>02 · 기사와 차량</p>
              <h2 className={`${H2} mt-2`}>화물에 맞는 차를 고르세요</h2>
            </div>
            <p className={`${LEAD} lg:justify-self-end lg:text-right`}>요청은 모든 기사님에게 보이고, 차종과 톤수가 맞는 기사님만 지원해요.</p>
          </Reveal>
          <Reveal delay={100} className="mt-6">
            <VehicleMatch />
          </Reveal>
      </Stage>

      {/* ⑥ 기사님: 왼쪽 장점 줄이 오른쪽 휴대폰 데모 장면에 맞춰 밝아짐 */}
      {/* ⑤-2 진행 상황 (강점 03): 로그인 후 화주 요청 상세 윗부분 미리보기 (문구는 detailText nowText · stepsOf 그대로) */}
      <ProgressPreview />

      <DriverSection />

      {/* ⑦ 마무리: 운송장 (#start) */}
      <ClosingWaybill />

      <SiteFooter />
    </div>
  )
}

/* ───────────── 요금 안내 꾸밈 ───────────── */

/** 요금 안내 배경: 가운데가 진하고 가장자리로 사라지는 옅은 점 격자 + 왼쪽 위 남색 · 오른쪽 아래 하늘색 번짐 (글자 대비에 영향 없을 만큼 옅게) */
function FeeBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0 bg-[radial-gradient(#c7d2fe_1.1px,transparent_1.1px)] [background-size:24px_24px] opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.16),transparent)]" />
      <div className="absolute -bottom-48 -right-40 h-[560px] w-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(56,189,248,0.14),transparent)]" />
    </div>
  )
}

/** 계산기 아래 공식 한 줄: 각 항목 점 색 = 원 그래프 조각 색. 휴대폰에서는 줄바꿈 */
function FeeFormula() {
  const parts = [
    { dot: 'bg-indigo-700', name: '기본', v: won(FEE.base) },
    { dot: 'bg-indigo-400', name: '거리', v: `km × ${won(FEE.perKm)}` },
    { dot: 'bg-sky-400', name: '톤수', v: `톤 × ${won(FEE.perTon)}` },
    { dot: 'bg-violet-400', name: '차종 · 화물 · 긴급', v: '해당할 때만 더함' },
  ]
  const op = (c) => <span className="text-[18px] font-semibold text-slate-400" aria-hidden="true">{c}</span>
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-2xl bg-white/80 px-4 py-3 ring-1 ring-slate-200 sm:px-5">
      <span className="mr-1 text-[15px] font-bold text-slate-900">요금 =</span>
      {parts.map((x, n) => (
        <span key={x.name} className="contents">
          {n > 0 && op('+')}
          <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-50 px-3 text-[14px] ring-1 ring-slate-200">
            <span className={`h-2.5 w-2.5 rounded-full ${x.dot}`} aria-hidden="true" />
            <b className="font-semibold text-slate-900">{x.name}</b>
            <span className="tabular-nums text-slate-600">{x.v}</span>
          </span>
        </span>
      ))}
      {op('→')}
      <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-3 text-[14px] font-semibold text-white">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-400" aria-hidden="true" />100원 단위 올림
      </span>
    </div>
  )
}

/* ───────────── 공통 훅 ───────────── */

/** 한 화면 섹션 맞춤 (진행 상황 ~ 운송장 · 바닥글).
 * 약하게: 스크롤을 멈춘 자리가 섹션 맨 위(또는 화면보다 긴 섹션의 맨 아래)에서 화면 높이의 35% 안쪽일 때만 그 섹션 맨 위로 부드럽게 맞춤 (가까운 쪽, 방향 무관).
 *   그보다 멀면 멈춘 자리 그대로 둠 → 중간에 멈춰도 끌려가지 않고, 거의 맞춰 멈췄을 때만 살짝 정돈됨.
 *   멈춘 뒤 0.25초 더 기다렸다가 맞춤 (트랙패드 관성 끝에서 바로 당기지 않게).
 * 히어로 · 이용 방법(긴 스크롤 영상)은 맞추지 않고 자유롭게. 영상 끝 ~ 바닥글 사이에서만 동작.
 * CSS scroll-snap(mandatory)을 쓰지 않는 까닭: 화면보다 긴 구간(첫 화면 · 영상)과 섞이면 휠 한 칸으로는 다음 칸으로 못 넘어가고 제자리에 붙잡힘.
 * 휠 이벤트를 막지 않음(passive). 1024px 미만에서는 끔. 화면보다 긴 섹션은 맨 위 · 맨 아래 두 자리에 맞춤.
 * 움직임 줄이기면 바로 이동 */
const SNAP_RANGE = 0.35 // 이 거리(화면 높이 비율) 안에서 멈췄을 때만 맞춤
function useSectionSnap() {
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
    // 멈출 수 있는 자리: 영상 마지막 화면, 섹션마다 맨 위, 바닥글 끝
    const stops = () => {
      const st = stages()
      const top = (el) => Math.round(el.getBoundingClientRect().top + window.scrollY)
      const first = top(st[0])
      const tall = st.filter((el) => el.offsetHeight > window.innerHeight + 1).map((el) => top(el) + el.offsetHeight - window.innerHeight)
      return [first - window.innerHeight, ...st.map(top), ...tall, root.scrollHeight - window.innerHeight].sort((a, b) => a - b)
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
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' })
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

/* ───────────── 기사님 (#driver) ───────────── */

const DRIVER_POINTS = [
  '운임이 먼저 보여서, 보고 고르면 돼요',
  '내 차종과 톤수로 지원할 수 있는 일인지 바로 알려줘요',
  '다음 할 일은 늘 같은 자리 큰 버튼 하나로 처리해요',
  '쉬는 날은 운행을 꺼 두면 돼요',
]

/* ───────────── 왜 화물잇다 (스토리의 시작) ─────────────
 * 첫 화면 바로 아래. "지금까지 이렇게 하던 일 → 화물잇다에서는" 네 줄로 왜 써야 하는지 한눈에.
 * 줄마다 자세히 보기 → 아래 강점 챕터(01 요금 · 02 기사와 차량 · 03 진행 상황)로 이동
 * 줄 모양: [그림 칸 + 항목 | 지금까지(회색, 그어 지움) | → | 화물잇다에서(옅은 남색 판, 굵게) | 자세히]
 * 연출 (줄이 화면에 처음 들어올 때 한 번, 줄마다 0.12초 차이): 지금까지 글에 줄이 그어짐 → 화살표가 밀려옴 → 남색 판이 올라오고 체크가 톡
 *   그어지는 줄만 배경 길이, 나머지는 transform · opacity. 휴대폰 · 움직임 줄이기면 처음부터 끝 모양
 * 휴대폰: 항목마다 판 하나(위 지금까지 · 아래 화물잇다 판) */
const WHY_ICON = {
  fee: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 9l1.6 6L12 10l2.4 5L16 9M7.5 12h9',
  driver: 'M2 7h12v9H2zM14 10h4.5l3 3.2V16H14M6 19.5a2 2 0 100-4 2 2 0 000 4zM17.5 19.5a2 2 0 100-4 2 2 0 000 4z',
  track: 'M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 1113 0c0 5.3-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  price: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
}
const WHY = [
  { k: '요금', icon: WHY_ICON.fee, before: '업체마다 전화해서 묻고, 흥정해서 정해요', after: '거리 · 차종 · 톤수를 넣으면 공식대로 바로 나와요', to: '#fee', more: '01 요금' },
  { k: '기사', icon: WHY_ICON.driver, before: '아는 기사님께 하나씩 연락해 빈 차를 찾아요', after: '맞는 차를 가진 기사님이 지원하고, 그중에서 골라 맡겨요', to: '#vehicle', more: '02 기사와 차량' },
  { k: '진행', icon: WHY_ICON.track, before: '도착했는지 기사님께 전화해서 확인해요', after: '출발 · 상차 · 하차가 시각과 함께 남아요', to: '#progress', more: '03 진행 상황' },
  { k: '금액', icon: WHY_ICON.price, before: '끝나고 나서 추가 요금이 붙기도 해요', after: '요청할 때 본 금액 그대로예요', to: '#fee', more: '01 요금' },
]
const WHY_COLS = 'lg:grid-cols-[136px_minmax(0,0.9fr)_32px_minmax(0,1.4fr)_128px]'

function WhySection() {
  return (
    <Stage id="why" className="bg-white">
      <Reveal>
        <p className={EYEBROW}>왜 화물잇다인가요</p>
        <h2 className={`${H2} mt-2`}>
          전화 돌리고 흥정하던 일,
          <br />
          화면 하나로 끝내요
        </h2>
        <p className={`${LEAD} mt-4 max-w-2xl`}>화주는 요금 · 기사 · 진행 상황을 한곳에서 보고, 기사님은 내 차에 맞는 일만 골라요.</p>
      </Reveal>

      <div className="mt-10 lg:mt-12">
        {/* PC 머리 줄 */}
        <div aria-hidden="true" className={`hidden items-center gap-x-6 pb-3 text-[15px] font-semibold lg:grid ${WHY_COLS}`}>
          <span />
          <span className="flex items-center gap-2 text-slate-500">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z" /></svg>
            지금까지
          </span>
          <span />
          <span className="flex items-center gap-2 pl-5 text-indigo-700">
            <span className="grid h-5 w-5 place-items-center rounded-md bg-indigo-700 text-[11px] font-bold text-white">잇</span>
            화물잇다에서
          </span>
          <span />
        </div>
        <ul className="grid gap-3 lg:gap-2">
          {WHY.map((w, i) => <WhyRow key={w.k} w={w} i={i} />)}
        </ul>
      </div>
    </Stage>
  )
}

function WhyRow({ w, i }) {
  const ref = useRef(null)
  const desk = useDesktop()
  const still = useReducedMotion() || !desk // 휴대폰 · 움직임 줄이기: 연출 없이 끝 모양
  const seen = useInView(ref, { threshold: 0.6, once: true })
  const on = still || seen
  const d = (ms) => ({ transitionDelay: still ? '0ms' : `${i * 120 + ms}ms` })
  const T = `transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${still ? 'transition-none' : ''}`
  return (
    <li ref={ref} className={`grid gap-3 rounded-2xl bg-page p-5 lg:items-center lg:gap-x-6 lg:rounded-none lg:border-t lg:border-slate-200 lg:last:border-b lg:bg-transparent lg:px-0 lg:py-4 ${WHY_COLS}`}>
      {/* 항목 */}
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 ${T}`} style={{ ...d(0), transform: on ? 'none' : 'scale(.8)', opacity: on ? 1 : 0 }}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={w.icon} /></svg>
        </span>
        <p className="text-[17px] font-bold text-slate-900 lg:text-[18px]">{w.k}</p>
      </div>

      {/* 지금까지: 회색 글 + 그어지는 줄 */}
      <p className="text-[16px] leading-relaxed text-slate-500 lg:text-[17px]">
        <span className="sr-only">지금까지: </span>
        {/* 줄이 여러 줄로 접혀도 줄마다 그어지게: 배경 선(box-decoration-break: clone)의 길이를 0 → 100% */}
        <span
          className="transition-[background-size] duration-700 ease-[cubic-bezier(.65,0,.35,1)] [box-decoration-break:clone] motion-reduce:transition-none"
          style={{ ...d(250), backgroundImage: 'linear-gradient(var(--color-slate-400), var(--color-slate-400))', backgroundRepeat: 'no-repeat', backgroundPosition: '0 58%', backgroundSize: `${on ? 100 : 0}% 1.5px`, WebkitBoxDecorationBreak: 'clone' }}
        >
          {w.before}
        </span>
      </p>

      {/* 화살표 */}
      <span aria-hidden="true" className={`hidden text-indigo-400 lg:block ${T}`} style={{ ...d(700), transform: on ? 'none' : 'translateX(-10px)', opacity: on ? 1 : 0 }}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </span>

      {/* 화물잇다에서: 옅은 남색 판 */}
      <p className={`flex items-start gap-3 rounded-xl bg-indigo-50 px-4 py-3.5 text-[17px] font-semibold leading-relaxed text-slate-900 lg:px-5 lg:py-4 lg:text-[18px] ${T}`} style={{ ...d(800), transform: on ? 'none' : 'translateY(10px)', opacity: on ? 1 : 0 }}>
        <span aria-hidden="true" className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-700 text-white transition-transform duration-300 ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none lg:mt-1`} style={{ ...d(1050), transform: on ? 'none' : 'scale(0)' }}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <span><span className="sr-only">화물잇다에서: </span>{w.after}</span>
      </p>

      {/* 자세히 */}
      <a href={w.to} className={`inline-flex min-h-11 w-fit items-center gap-1 rounded-lg text-[15px] font-semibold text-indigo-700 hover:text-indigo-900 lg:justify-self-end ${FOCUS}`}>
        {w.more}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </a>
    </li>
  )
}

/** 왼쪽 글 + 오른쪽 기사 앱 데모. 데모가 요청 찾기면 1번 줄, 요청 상세면 2번 줄, 진행 중이면 3번 줄이 밝아짐 (DriverPreview onBeat) */
function DriverSection() {
  const [beat, setBeat] = useState(null)
  return (
    <Stage id="driver" className="overflow-hidden bg-indigo-50 text-slate-900">
      <div className="grid w-full gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-20">
        <Reveal>
          <p className={EYEBROW}>기사님이신가요?</p>
          <h2 className={`mt-2 ${H2}`}>
            내 차에 맞는 일을
            <br />
            골라서 지원하세요
          </h2>
          <ul className="mt-6 space-y-1 text-lg">
            {DRIVER_POINTS.map((t, n) => {
              const on = beat === n
              return (
                <li key={t} className={`relative flex gap-3 rounded-lg py-1.5 pl-4 pr-2 transition-colors duration-300 motion-reduce:transition-none ${on ? 'bg-white font-semibold text-slate-900' : 'text-slate-600'}`}>
                  {/* 지금 데모 장면에 맞는 줄: 왼쪽 막대 (색만으로 구분하지 않게 굵기 · 바탕도 같이) */}
                  <span aria-hidden="true" className={`absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-full bg-indigo-600 transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${on ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'}`} />
                  <span className={`mt-1 transition-colors duration-300 motion-reduce:transition-none ${on ? 'text-indigo-700' : 'text-slate-400'}`}><IconCheckSmall /></span>
                  {t}
                </li>
              )
            })}
          </ul>
          <Link to="/signup?role=DRIVER" className={`${CTA} mt-8 focus-visible:ring-offset-indigo-50`}>
            기사로 가입하기
          </Link>
          <p className="mt-3 text-[15px] text-slate-600">휴대폰으로 쓰기 좋게 만들었어요. 운행 중에는 큰 버튼과 길찾기 · 전화로 처리해요.</p>
        </Reveal>
        {/* 휴대폰은 자체 등장 연출(아래에서 솟아오름)이 있어서 Reveal로 감싸지 않음. 휴대폰은 원래 크기(616px) */}
        <Suspense fallback={<div className="min-h-[616px]" aria-hidden="true" />}><DriverPreview onBeat={setBeat} /></Suspense>
      </div>
    </Stage>
  )
}

/** 화면에 들어올 때마다 나타남 (토스식).
 * 아래로 스크롤해 들어오면 아래에서 올라오고, 위로 스크롤해 다시 들어오면 위에서 내려온다.
 * 화면 밖으로 완전히 나가면 다시 숨겨 두었다가 다음에 들어올 때 또 재생. 움직임 줄이기면 항상 보임 */
function Reveal({ as: Tag = 'div', delay = 0, className = '', children }) {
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

/* ───────────── 요금 검색 (항공권 검색창 형태) ───────────── */

// 칸 오류를 안내 줄에 보여 줄 순서와 이름 (화면의 칸 순서와 같음)
const FIELD_ORDER = ['from', 'to', 'distanceKm']
const FIELD_LABEL = { from: '출발지', to: '도착지', distanceKm: '거리' }

function FareSearch() {
  const [form, setForm] = useState({ from: '', to: '', distanceKm: '', vehicle: 'CARGO', tonnage: '1' })
  const [errors, setErrors] = useState({})
  const [fee, setFee] = useState(null)
  const [loading, setLoading] = useState(false)
  const uid = useId()
  const id = (k) => `${uid}-${k}`

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined, server: undefined }))
    setFee(null)
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    const km = Number(form.distanceKm)
    const next = {}
    if (!form.from.trim()) next.from = '출발지를 입력해 주세요'
    if (!form.to.trim()) next.to = '도착지를 입력해 주세요'
    if (!form.distanceKm) next.distanceKm = '거리를 입력해 주세요'
    else if (km <= 0 || km > 2000) next.distanceKm = '1~2,000km로 입력해 주세요'
    setErrors(next)
    if (Object.keys(next).length) {
      document.getElementById(id(Object.keys(next)[0]))?.focus()
      return
    }
    setLoading(true)
    try {
      const res = await estimateFee({ distanceKm: km, requiredTonnage: Number(form.tonnage), requiredVehicleType: form.vehicle, cargoTemperature: 'AMBIENT', fragile: false })
      setFee(res.data)
    } catch (err) {
      setErrors({ server: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  const cell = (k) =>
    `relative flex min-w-0 flex-col justify-center px-5 py-2 transition-colors motion-reduce:transition-none ${
      errors[k] ? 'bg-rose-50' : 'focus-within:bg-indigo-50'
    }`
  const lab = (k) => `text-[14px] font-semibold ${errors[k] ? 'text-rose-700' : 'text-slate-600'}`
  const inp = 'h-11 w-full min-w-0 bg-transparent text-lg font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-500'
  const ddBtn = 'h-11 text-lg font-medium text-slate-900'

  // 오류 때도 칸 이름(라벨)은 그대로, 칸 높이도 그대로. 오류 문장은 검색창 아래 안내 줄에 "거리: …"처럼 첫 번째 것만.
  // 그 줄에 나온 칸의 입력만 aria-describedby 로 줄과 연결 (다른 오류 칸은 aria-invalid 만)
  const shownErr = FIELD_ORDER.find((k) => errors[k])
  const errProps = (k) =>
    errors[k] ? { 'aria-invalid': 'true', ...(k === shownErr && { 'aria-describedby': id('msg') }) } : {}
  const field = (k, label, input) => (
    <div className={cell(k)}>
      <label htmlFor={id(k)} id={id(`${k}-label`)} className={lab(k)}>
        {label}
      </label>
      {input}
    </div>
  )
  // 문장에 칸 이름이 이미 있으면("출발지를 입력해 주세요") 그대로, 없으면 "거리: …"처럼 앞에 붙임
  const withLabel = (k) => (errors[k].includes(FIELD_LABEL[k]) ? errors[k] : `${FIELD_LABEL[k]}: ${errors[k]}`)
  const msg = shownErr ? withLabel(shownErr) : errors.server

  return (
    <div id="top-search" className="mt-10 sm:mt-12">
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid rounded-2xl border border-slate-300 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.08)] divide-y divide-slate-200 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,0.75fr)_minmax(0,0.85fr)_minmax(0,0.7fr)_auto] lg:divide-x lg:divide-y-0 [&>*:first-child]:rounded-t-2xl lg:[&>*:first-child]:rounded-l-2xl lg:[&>*:first-child]:rounded-tr-none"
      >
        {field('from', '출발지', <input id={id('from')} {...errProps('from')} className={inp} placeholder="어디서 출발하나요?" value={form.from} onChange={(e) => set('from', e.target.value)} />)}
        {field('to', '도착지', <input id={id('to')} {...errProps('to')} className={inp} placeholder="어디로 보내나요?" value={form.to} onChange={(e) => set('to', e.target.value)} />)}
        {field(
          'distanceKm',
          '거리',
          <span className="flex items-center gap-1.5">
            <input id={id('distanceKm')} {...errProps('distanceKm')} type="number" inputMode="decimal" min="1" max="2000" className={`${inp} mt-0 tabular-nums`} placeholder="35" value={form.distanceKm} onChange={(e) => set('distanceKm', e.target.value)} />
            <span className="text-base font-medium text-slate-600">km</span>
          </span>,
        )}
        <div className={cell('vehicle')}>
          <span id={id('vehicle-label')} className={lab('vehicle')}>차종</span>
          <Dropdown id={id('vehicle')} labelledBy={id('vehicle-label')} value={form.vehicle} onChange={(v) => set('vehicle', v)} options={VEHICLE_TYPES} buttonClassName={ddBtn} focusClass="" />
        </div>
        <div className={cell('tonnage')}>
          <span id={id('tonnage-label')} className={lab('tonnage')}>톤수</span>
          <Dropdown id={id('tonnage')} labelledBy={id('tonnage-label')} value={form.tonnage} onChange={(v) => set('tonnage', v)} options={TONNAGE_OPTIONS} buttonClassName={ddBtn} focusClass="" />
        </div>
        <div className="p-3">
          <button
            type="submit"
            disabled={loading}
            className={`${BTN} h-full min-h-14 w-full bg-indigo-700 px-8 text-lg text-white hover:bg-indigo-800 active:bg-indigo-900 disabled:cursor-not-allowed disabled:bg-indigo-300`}
          >
            {loading ? '계산 중…' : '요금 확인'}
          </button>
        </div>
      </form>

      {/* 안내 줄: 평소엔 도움말, 칸 오류면 첫 번째 칸 오류, 아니면 서버 오류 */}
      <p id={id('msg')} className={`mt-3 flex items-center gap-2 text-[15px] ${msg ? 'font-medium text-rose-700' : 'text-slate-600'}`} role={errors.server && !shownErr ? 'alert' : undefined}>
        {msg ? (
          <>
            <IconAlert />
            {msg}
          </>
        ) : (
          '로그인 없이 볼 때는 거리를 직접 넣어요. 요청할 때는 주소로 계산해요.'
        )}
      </p>

      <div aria-live="polite">{fee && <FareResult fee={fee} form={form} />}</div>
    </div>
  )
}

function FareResult({ fee, form }) {
  const vehicleLabel = VEHICLE_TYPES.find((v) => v.value === form.vehicle)?.label ?? ''
  const items = [
    { label: '기본 요금', value: fee.baseFee },
    { label: `거리 ${form.distanceKm}km`, value: fee.distanceFee },
    { label: `톤수 ${form.tonnage}톤`, value: fee.tonnageFee },
  ]
  if (fee.vehicleFee > 0) items.push({ label: `차종 ${vehicleLabel}`, value: fee.vehicleFee })
  if (fee.cargoFee > 0) items.push({ label: '화물 추가', value: fee.cargoFee })
  const roundUp = fee.total - items.reduce((s, i) => s + i.value, 0)
  if (roundUp > 0) items.push({ label: '100원 단위 올림', value: roundUp })

  return (
    <div className="mt-6 grid gap-6 rounded-2xl bg-page p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center lg:gap-12">
      <div>
        <p className="text-[15px] font-semibold text-slate-600">
          {form.from} → {form.to}, {vehicleLabel} {form.tonnage}톤
        </p>
        <p className="mt-2 text-[44px] font-bold leading-none tracking-tight tabular-nums">{won(fee.total)}</p>
        {/* 요청 화면은 state.copy 를 받아 폼을 채움(restoreRequest, 상세의 "다시 요청"과 같은 통로). 로그인을 거쳐도 ProtectedRoute → 로그인 → 여기로 state 가 이어짐
            거리는 요청 화면이 주소로 다시 계산(restoreRequest 가 distanceKm 를 건너뜀). 화물 종류는 넘기지 않음 → 폼 기본값 */}
        <Link
          to="/company/requests/new"
          state={{
            copy: {
              pickupAddress: form.from.trim(),
              deliveryAddress: form.to.trim(),
              distanceKm: form.distanceKm,
              requiredVehicleType: form.vehicle,
              requiredTonnage: form.tonnage,
            },
          }}
          className={`${BTN} mt-6 h-14 bg-indigo-700 px-7 text-lg text-white hover:bg-indigo-800 active:bg-indigo-900`}
        >
          이 조건으로 요청하기
        </Link>
      </div>
      <dl className="grid gap-x-10 gap-y-3 text-[17px] sm:grid-cols-2">
        {items.map((i) => <Row key={i.label} label={i.label} value={won(i.value)} />)}
      </dl>
    </div>
  )
}

/* ───────────── 스크롤 스토리: 상품 → 박스 → 트럭 → 고객 ───────────── */

function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  )
}

/* ───────────── 아이콘 · 일러스트 (직접 그린 SVG) ───────────── */

/* 히어로 카드에서 돌아가며 보여줄 예시. 금액은 직접 적지 않고 shared.js 의 calcFee(FeeCalculator 공식)로 계산 */
const HERO_QUOTES = [
  { km: 35, type: 'CARGO', ton: '1' }, // 122,500원
  { km: 50, type: 'WING_BODY', ton: '2.5' }, // 185,000원
  { km: 80, type: 'REFRIGERATED', ton: '5' }, // 300,000원
  { km: 12, type: 'CARGO', ton: '1' }, // 88,000원
].map((q) => ({
  ...q,
  vehicle: VEHICLE_TYPES.find((v) => v.value === q.type)?.label ?? q.type,
  fee: calcFee({ km: q.km, ton: q.ton, vehicle: q.type }).total,
}))
/* 진행 상태: 화주 화면의 상태 이름(office statusLabel) · 색(STATUS_TONE). 설명은 detailText nowText 제목을 카드 한 줄에 맞게 줄인 것 */
const heroStatus = (status, d, { pending = false, done = false } = {}) => {
  const tone = pending ? STATUS_TONE.REQUESTED : STATUS_TONE[status]
  return { label: statusLabel(status, pending), d, dot: tone.dot, ring: tone.chip.split(' ')[0], done }
}
const HERO_STATUS = [
  heroStatus('REQUESTED', '기사님 찾는 중'),
  heroStatus('ASSIGNED', '수락 기다리는 중', { pending: true }),
  heroStatus('ASSIGNED', '출발 전'),
  heroStatus('PICKED_UP', '하차지로 가는 중'),
  heroStatus('DELIVERED', '완료 확인할 차례'),
  heroStatus('COMPLETED', '운송이 끝났어요', { done: true }),
]

/** ms마다 0 → length-1 순환. 움직임 줄이기면 멈춤 */
function useCycle(length, ms, paused = false) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reduce || paused) return
    const id = setInterval(() => setI((v) => (v + 1) % length), ms)
    return () => clearInterval(id)
  }, [length, ms, reduce, paused])
  return i
}

/** 히어로 오른쪽: 3D 트럭 + 택배 상자(Fluent Emoji) + 떠 있는 카드들. 요금 예시와 진행 상태가 계속 바뀜 */
/** 팔레트 위에 쌓인 상자 */
function PalletBoxes() {
  const box = (x, y, w, h, k) => (
    <g key={k}>
      <rect x={x} y={y} width={w} height={h} rx="2" fill="url(#pb-box)" stroke="#B4834E" strokeWidth="1" />
      <rect x={x + w / 2 - 4} y={y} width="8" height={h} fill="#E9D3B0" opacity="0.9" />
      <rect x={x + 5} y={y + h - 11} width="12" height="6" rx="1" fill="#fff" opacity="0.85" />
    </g>
  )
  return (
    <svg viewBox="0 0 120 120" className="h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="pb-box" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E2B47C" />
          <stop offset="1" stopColor="#C89358" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="116" rx="54" ry="4" fill="#0F172A" opacity="0.12" />
      {box(14, 62, 46, 38, 'a')}
      {box(60, 62, 46, 38, 'b')}
      {box(30, 26, 46, 36, 'c')}
      {/* 팔레트 */}
      <rect x="8" y="100" width="104" height="5" rx="1" fill="#94A3B8" />
      <rect x="12" y="105" width="10" height="8" fill="#64748B" />
      <rect x="55" y="105" width="10" height="8" fill="#64748B" />
      <rect x="98" y="105" width="10" height="8" fill="#64748B" />
      <rect x="8" y="111" width="104" height="3" rx="1" fill="#94A3B8" />
    </svg>
  )
}

function HeroArt() {
  const ref = useRef(null)
  const [paused, setPaused] = useState(false) // 사용자가 일시정지 버튼으로 멈춤
  const [inView, setInView] = useState(true) // 화면에 보이는지 (밖이면 멈춤, design.md 2.6). 첫 화면이라 처음엔 보이는 것으로
  const reduce = useReducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  // 일시정지와 화면 밖 멈춤은 따로: 사용자가 멈춰 둔 상태면 다시 화면에 들어와도 멈춰 있음
  const stopped = paused || !inView
  const qi = useCycle(HERO_QUOTES.length, 3200, stopped)
  const si = useCycle(HERO_STATUS.length, 2000, stopped)
  const q = HERO_QUOTES[qi]
  const st = HERO_STATUS[si]
  const fee = useCountTo(q.fee)

  return (
    <div ref={ref} className="relative mx-auto w-full max-w-[560px]">
      <HeroArtScene q={q} qi={qi} st={st} si={si} fee={fee} paused={stopped} />
      {/* 계속 움직이는 연출이라 멈춤 버튼 (움직임 줄이기 설정이면 이미 멈춰 있어서 숨김) */}
      {!reduce && <PauseToggle size="lg" paused={paused} onToggle={() => setPaused((v) => !v)} className="absolute bottom-0 right-0 z-10" />}
    </div>
  )
}

function HeroArtScene({ q, qi, st, si, fee, paused }) {
  return (
    <div aria-hidden="true" className={`relative h-[320px] w-full sm:h-[400px] ${paused ? '[&_*]:[animation-play-state:paused]' : ''}`}>
      {/* 배경 판 + 바닥선 */}
      <div className="absolute inset-x-0 bottom-6 top-8 overflow-hidden rounded-2xl bg-gradient-to-b from-indigo-50 to-white ring-1 ring-slate-200/70">
        <span className="absolute inset-x-0 bottom-[calc(4.5rem-1.5rem)] h-px bg-slate-300 sm:bottom-[calc(5.5rem-1.5rem)]" />
      </div>

      {/* 예시 표시 (design.md 4.1): 그림 전체에 한 번, 배경 판 위 왼쪽 빈자리에 작은 글자만. 떠다니지 않음 */}
      <p className="absolute left-1 top-1 text-[14px] text-slate-600">예시 화면</p>

      {/* 화물차(컨셉 보드 사진)가 땅에 서 있고, 뒤쪽에 상차를 기다리는 팔레트 화물. 정보 카드만 떠 있다 */}
      <div className="absolute bottom-[65px] left-1 w-[290px] sm:bottom-[78px] sm:left-2 sm:w-[380px]">
        <TruckPhoto img={TRUCK_IMG.WING_BODY} eager />
      </div>
      <div className="absolute bottom-[68px] right-4 w-[72px] sm:bottom-[83px] sm:right-5 sm:w-[96px]">
        <PalletBoxes />
      </div>

      {/* 예상 요금: 금액은 숫자가 굴러가듯, 조건 줄은 아래에서 올라오며 바뀜 */}
      <div className="animate-float-a absolute right-0 top-0 w-[184px] rounded-2xl bg-white px-5 py-4 shadow-[0_18px_40px_rgba(15,23,42,0.16)] ring-1 ring-slate-200 [animation-delay:-1s] will-change-transform">
        <p className="text-[14px] font-semibold text-slate-600">예상 요금</p>
        <p className="text-[26px] font-bold leading-tight tabular-nums text-slate-900">{won(fee)}</p>
        <p className="mt-0.5 h-5 overflow-hidden text-[14px] leading-5 text-slate-600">
          <span key={qi} className="animate-ticker block">{q.km}km, {q.vehicle} {q.ton}톤</span>
        </p>
      </div>

      {/* 조건 일치 */}
      <div className="animate-float-c absolute left-0 top-14 flex items-center gap-2 rounded-full bg-white py-2 pl-2 pr-4 shadow-[0_14px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 [animation-delay:-3.5s] will-change-transform">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-50 text-emerald-700"><IconCheckSmall /></span>
        <span className="h-5 overflow-hidden text-[14px] font-semibold text-slate-900">
          <span key={qi} className="animate-ticker block whitespace-nowrap">{q.vehicle} {q.ton}톤 이상 차만 지원해요</span>
        </span>
      </div>

      {/* 진행 상태: 배차 대기 → 수락 대기 → 배차됨 → 운송 중 → 하차 완료 → 완료 (화주 화면 상태 이름) */}
      <div className="animate-float-b absolute bottom-0 left-4 flex w-[280px] items-center sm:w-[300px] gap-3 rounded-2xl bg-white py-3 pl-3 pr-4 shadow-[0_14px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 [animation-delay:-5s] will-change-transform">
        <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors duration-300 ${st.ring}`}>
          {st.done ? (
            <span className="grid h-5 w-5 place-items-center rounded-full bg-green-600 text-white"><IconCheckTiny /></span>
          ) : (
            <span className={`h-3 w-3 rounded-full ${st.dot}`} />
          )}
        </span>
        <span className="h-10 min-w-0 overflow-hidden">
          <span key={si} className="animate-ticker block">
            <span className="block text-[15px] font-bold text-slate-900">{st.label}</span>
            <span className="block truncate text-[14px] leading-5 text-slate-600">{st.d}</span>
          </span>
        </span>
        {/* 단계 점 */}
        <span className="ml-auto flex shrink-0 gap-1">
          {HERO_STATUS.map((x, k) => (
            <span key={x.label} className={`h-1.5 rounded-full transition-all duration-300 ${k === si ? 'w-4 bg-slate-900' : k < si ? 'w-1.5 bg-slate-400' : 'w-1.5 bg-slate-200'}`} />
          ))}
        </span>
      </div>
    </div>
  )
}

/** 같은 페이지 안 이동(#fee 등): 멀리 떨어진 곳은 목적지 바로 앞까지 순간 이동한 뒤 짧게만 부드럽게 스크롤.
 * 그래야 중간의 긴 스크롤 영상(이용 방법)을 끝까지 다 지나가며 기다리지 않음 (토스 방식). */
function useQuickAnchorJump() {
  useEffect(() => {
    // 목적지 구간 맨 위가 화면 맨 위에 오도록 (아래로 가면 머리줄이 숨으니 0, 위로 가면 머리줄 높이만큼 비움)
    // 한 화면 섹션(data-stage)은 위 64px 을 머리줄 자리로 비워 두었으므로 위로 갈 때도 섹션 맨 위를 화면 맨 위에 맞춤
    const targetY = (el) => {
      const top = window.scrollY + el.getBoundingClientRect().top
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
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const vh = window.innerHeight
      const goal = targetY(el)
      const dist = goal - window.scrollY
      if (!reduce && Math.abs(dist) > vh * 1.2) {
        // 목적지 한 화면 반 앞(위로 갈 땐 뒤)까지 바로 이동
        window.scrollTo({ top: goal - Math.sign(dist) * vh * 0.6, behavior: 'instant' })
      }
      window.scrollTo({ top: goal, behavior: reduce ? 'auto' : 'smooth' })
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

/* ───────────── 첫 화면 판 → 화면 가득 (토스식) ─────────────
 * PC(1024px 이상)에서 첫 화면(#top)이 처음에는 양옆 · 아래 16px 띄운 둥근 판(모서리 28px)으로 보이고,
 * 아래로 내리는 만큼(0 → 240px) 판이 넓어져 화면 가득 · 모서리 0 이 됨. 다시 올리면 판으로 돌아감
 * clip-path 만 바꿈 (자리 · 크기는 그대로라 아래 내용이 밀리지 않음). 휴대폰 · 움직임 줄이기면 처음부터 화면 가득 */
const EXPAND_PX = 240
const CARD_GAP = 16
const CARD_R = 28
function useHeroExpand() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const wide = window.matchMedia('(min-width: 1024px)')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0
    const paint = () => {
      raf = 0
      if (!wide.matches || reduce.matches) { el.style.clipPath = ''; return }
      const t = Math.min(1, Math.max(0, window.scrollY / EXPAND_PX))
      const k = 1 - t * t * (3 - 2 * t) // 남은 여백 비율: 스크롤에 맞춰 고르게 (시작 · 끝만 살짝 부드럽게)
      const g = (CARD_GAP * k).toFixed(2)
      el.style.clipPath = `inset(0px ${g}px ${g}px ${g}px round ${(CARD_R * k).toFixed(2)}px)`
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint) }
    paint()
    window.addEventListener('scroll', onScroll, { passive: true })
    wide.addEventListener('change', paint)
    reduce.addEventListener('change', paint)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      wide.removeEventListener('change', paint)
      reduce.removeEventListener('change', paint)
      el.style.clipPath = ''
    }
  }, [])
  return ref
}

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
  { id: 'progress', label: '진행 상황' },
  { id: 'driver', label: '기사님' },
  { id: 'start', label: '시작하기' },
]

const WIDE_MQ = '(min-width: 1440px)'
const ROW = 18 // 줄 높이(px) = 선 사이 간격
const BAR = 32 // 선 최대 길이(px). 실제 길이는 scaleX
const BAR_MIN = 12
const SIGMA = 1.1 // 굴곡 폭 (줄 단위). 클수록 완만
const bend = (d) => Math.exp(-(d * d) / (2 * SIGMA * SIGMA)) // 0~1

function SideNav() {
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
