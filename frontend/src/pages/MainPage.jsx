import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, PauseToggle } from '../components/common/ui'
import { estimateFee } from '../api/requestApi'
import TruckPhoto from '../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../components/trucks/truckImages'
import { useReducedMotion } from '../utils/useReducedMotion'
// 이용 방법(#how): 화주 요청 상세 화면으로 보여 주는 스크롤 이야기 (왼쪽 섹션 내비가 처음부터 지켜봐야 해서 바로 불러옴)
import ProgressPreview from '../components/landing/ProgressPreview'
import PublicHeader from '../components/layout/PublicHeader'
import { errorMessage } from '../api/axios'
import { VEHICLE_TYPES, won } from '../utils/format'
import { STATUS_TONE, statusLabel } from '../components/company/office'
import { TONNAGE_OPTIONS, BTN, WRAP, H2, LEAD, EYEBROW, CTA, calcFee, useCountTo, useInView, FEE, GridLines, useDesktop, useScrollStep, stepTop } from './main/shared'
import Stage from './main/Stage'
import { scrollToSmooth, useSmoothScroll } from './main/smoothScroll'
import { IconCheckTiny, IconCheckSmall, IconAlert } from './main/icons'
import SiteFooter from './main/SiteFooter'
import HeroParcels from './main/HeroParcels'
import VehicleMatch from './main/VehicleMatch'
import ClosingWaybill from './main/ClosingWaybill'
import BrandFinale from './main/BrandFinale'
import FeeHelp from './main/FeeHelp'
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
  { href: '#driver', label: '기사님' },
]

export default function MainPage() {
  useSmoothScroll()
  useQuickAnchorJump()
  useSectionSnap()
  return (
    <div className="main-v2 min-h-screen bg-white text-slate-900">
      <PublicHeader links={NAV} />
      <SideNav />

      {/* 첫 화면: 히어로가 화면 높이(헤더 제외)에 딱 맞게 끝남. 강점 네 가지는 바로 아래 "왜 화물잇다" 에서 */}
      {/* 바탕: 맨 위 헤더(indigo-50)에서 이어지는 옅은 남색 → 회색(page) 그라데이션, 화면 가득 (둥근 판 없음) */}
      <div id="top" className="flex min-h-[calc(100svh-4rem)] flex-col">
      {/* ① 히어로 + 요금 검색 */}
      {/* 배경: 떠다니는 작은 택배 상자 (마우스를 올려 두면 모여서 상차 · 하차 핀 → 배달, HeroParcels) */}
      <section className="relative isolate flex flex-1 items-center bg-gradient-to-b from-indigo-50 to-white">
        <GridLines />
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

      {/* ③ 이용 방법: 왼쪽 단계 + 오른쪽 실제 화주 화면(노트북), 스크롤하는 만큼 단계가 바뀜 */}
      <ProgressPreview />


      {/* ④ 요금 안내: 배경(옅은 점 격자 + 두 색 번짐) / 머리표 + 제목 줄(+ 요금 기준 도움말) / 큰 계산기 / 아래 공식 한 줄(원 그래프 색과 같은 점) */}
      <Stage id="fee" className="relative isolate overflow-x-clip bg-gradient-to-b from-white to-slate-50">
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
      <Stage id="vehicle" className="bg-gradient-to-b from-slate-50 to-white">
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
      <DriverSection />

      {/* ⑦ 마지막 장면: 검은 화면에서 "화물"과 "잇다"가 경로 선으로 이어져 로고가 됨 */}
      <BrandFinale />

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
      // 스크롤 이야기(data-steps): 단계마다 한 화면씩 멈출 자리
      const steps = st.flatMap((el) => Array.from({ length: Math.max(0, Number(el.dataset.steps || 0) - 1) }, (_, k) => top(el) + (k + 1) * window.innerHeight))
      // 스크롤 연출 구간(data-snap-at="0.84"): 그 비율 자리 하나만 (마지막 로고 장면)
      const marks = [...document.querySelectorAll('[data-snap-at]')].flatMap((el) => el.dataset.snapAt.split(',').map((f) => top(el) + Math.round(Number(f) * (el.offsetHeight - window.innerHeight))))
      return [first - window.innerHeight, ...st.map(top), ...tall, ...steps, ...marks, root.scrollHeight - window.innerHeight].sort((a, b) => a - b)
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

/* ───────────── 기사님 (#driver) ───────────── */

const DRIVER_POINTS = [
  '운임이 먼저 보여서, 보고 고르면 돼요',
  '내 차종과 톤수로 지원할 수 있는 일인지 바로 알려줘요',
  '다음 할 일은 늘 같은 자리 큰 버튼 하나로 처리해요',
  '쉬는 날은 운행을 꺼 두면 돼요',
]

/* ───────────── 왜 화물잇다 (스토리의 시작) ─────────────
 * 첫 화면 바로 아래. 토스식 큰 카드 네 장: 카드 위 = 화물잇다 화면 예시(그림 칸), 아래 = 지금까지(회색, 그어 지움) → 화물잇다에서(굵은 제목)
 * 카드를 누르면 아래 챕터(이용 방법 · 01 요금 · 02 기사와 차량)로 이동
 * PC(1280px~): 네 장이 한 줄로 화면 폭을 채움 / 그보다 좁으면 옆으로 넘기는 카드 줄(스크롤 · 스냅)
 * 연출: 카드가 처음 보일 때 한 번, 카드마다 0.12초 차이로 지금까지 글에 줄이 그어짐 (배경 길이만). 움직임 줄이기면 처음부터 끝 모양
 * 그림 칸 금액은 히어로 예시와 같은 조건(35km · 카고 1톤)을 calcFee 로 계산한 값 */
const WHY = [
  { k: 'fee', before: '업체마다 전화해서 묻고, 흥정해서 정해요', after: '거리 · 차종 · 톤수를 넣으면 공식대로 바로 나와요', to: '#fee', more: '01 요금', tint: 'from-indigo-50 to-white' },
  { k: 'driver', before: '아는 기사님께 하나씩 연락해 빈 차를 찾아요', after: '맞는 차를 가진 기사님이 지원하고, 그중에서 골라 맡겨요', to: '#vehicle', more: '02 기사와 차량', tint: 'from-sky-50 to-white' },
  { k: 'track', before: '도착했는지 기사님께 전화해서 확인해요', after: '출발 · 상차 · 하차가 시각과 함께 남아요', to: '#how', more: '이용 방법', tint: 'from-indigo-50 to-white' },
  { k: 'price', before: '끝나고 나서 추가 요금이 붙기도 해요', after: '요청할 때 본 금액 그대로예요', to: '#fee', more: '01 요금', tint: 'from-slate-100 to-white' },
]
const WHY_FEE = calcFee({ km: 35, ton: 1 })

function WhySection() {
  return (
    <Stage id="why" className="bg-gradient-to-b from-white via-peach-50 to-white">
      {/* 토스식: 가운데 제목 → 화면 폭을 채우는 그림 판 네 장(이어 붙임) → 판 아래 글 */}
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className={EYEBROW}>왜 화물잇다인가요</p>
        <h2 className={`${H2} mt-2`}>
          전화 돌리고 흥정하던 일,
          <br />
          화면 하나로 끝내요
        </h2>
        <p className={`${LEAD} mx-auto mt-4 max-w-[34rem] break-keep text-balance`}>화주는 요금 · 기사 · 진행 상황을 한곳에서 보고, 기사님은 내 차에 맞는 일만 골라요.</p>
      </Reveal>

      <ul className="-mx-4 mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:-mx-10 lg:mt-12 lg:px-10 xl:mx-0 xl:grid xl:grid-cols-4 xl:gap-3 xl:overflow-visible xl:px-0 xl:pb-0 [&::-webkit-scrollbar]:hidden">
        {WHY.map((w, i) => <WhyCard key={w.k} w={w} i={i} />)}
      </ul>
      <p className="mt-4 text-[14px] text-slate-600 xl:text-center">판 속 화면은 예시예요. 금액은 실제 요금 공식으로 계산했어요.</p>
    </Stage>
  )
}

/* 판 바탕: 여러 색이 번지는 옅은 그라데이션 (토스식). 카드마다 번지는 자리 · 색을 다르게 */
const MESH = [
  'radial-gradient(60% 50% at 15% 10%, var(--color-sky-100), transparent 70%), radial-gradient(55% 55% at 95% 30%, var(--color-indigo-200), transparent 70%), radial-gradient(65% 55% at 85% 100%, var(--color-peach-200), transparent 70%), linear-gradient(var(--color-indigo-50), var(--color-indigo-50))',
  'radial-gradient(60% 55% at 85% 10%, var(--color-indigo-100), transparent 70%), radial-gradient(60% 60% at 5% 75%, var(--color-sky-200), transparent 70%), radial-gradient(55% 45% at 75% 100%, var(--color-peach-100), transparent 70%), linear-gradient(var(--color-sky-50), var(--color-sky-50))',
  'radial-gradient(55% 50% at 15% 15%, var(--color-peach-100), transparent 70%), radial-gradient(60% 60% at 95% 80%, var(--color-indigo-200), transparent 70%), radial-gradient(60% 50% at 30% 100%, var(--color-violet-100), transparent 70%), linear-gradient(var(--color-indigo-50), var(--color-indigo-50))',
  'radial-gradient(60% 55% at 85% 15%, var(--color-sky-100), transparent 70%), radial-gradient(60% 60% at 10% 95%, var(--color-peach-200), transparent 70%), radial-gradient(55% 55% at 55% 50%, var(--color-violet-100), transparent 70%), linear-gradient(var(--color-indigo-50), var(--color-indigo-50))',
]

function WhyCard({ w, i }) {
  const ref = useRef(null)
  const still = useReducedMotion()
  const seen = useInView(ref, { threshold: 0.4, once: true })
  const on = still || seen
  // 마우스(정밀 포인터)가 있는 화면: 올리거나 키보드로 오면 실제 동작. 터치 화면은 판이 보이면 한 번 실제 동작
  const [fine] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches)
  const [hot, setHot] = useState(false)
  const live = fine ? hot : seen
  return (
    <li ref={ref} className="w-[80vw] max-w-[340px] shrink-0 snap-start xl:w-auto xl:max-w-none">
      <a
        href={w.to}
        onPointerEnter={() => setHot(true)}
        onPointerLeave={() => setHot(false)}
        onFocus={() => setHot(true)}
        onBlur={() => setHot(false)}
        className={`group block rounded-2xl ${FOCUS}`}
      >
        {/* 그림 판: 화면 예시 (장식). 판 위 화면은 둥둥 떠 있고, 평소엔 "돌아가는" 작은 움직임 → 올리면 실제 동작 */}
        <div aria-hidden="true" className="relative grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl" style={{ backgroundImage: MESH[i] }}>
          <div className="w-[84%] animate-float-c will-change-transform" style={{ animationDelay: `${-i * 1.4}s` }}>
            <WhyArt k={w.k} live={live} />
          </div>
          {/* 오른쪽 아래 화살표 동그라미 (토스식) */}
          <span className="absolute bottom-5 right-5 grid h-12 w-12 place-items-center rounded-full bg-white/60 text-slate-900 ring-1 ring-white/70 backdrop-blur-md transition-[background-color,translate] duration-300 ease-out group-hover:translate-x-0.5 group-hover:bg-white motion-reduce:transition-none">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </span>
        </div>
        <div className="px-1 pt-5 xl:px-5">
          <p className="text-[20px] font-bold leading-snug text-balance text-slate-900 xl:text-[22px]">
            <span className="sr-only">화물잇다에서: </span>
            {w.after}
          </p>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
            <span className="sr-only">지금까지: </span>
            {/* 여러 줄로 접혀도 줄마다 그어지게: 배경 선(box-decoration-break: clone)의 길이 0 → 100% */}
            <span
              className="transition-[background-size] duration-700 ease-[cubic-bezier(.65,0,.35,1)] [box-decoration-break:clone] motion-reduce:transition-none"
              style={{ transitionDelay: still ? '0ms' : `${i * 120 + 200}ms`, backgroundImage: 'linear-gradient(var(--color-slate-400), var(--color-slate-400))', backgroundRepeat: 'no-repeat', backgroundPosition: '0 58%', backgroundSize: `${on ? 100 : 0}% 1.5px`, WebkitBoxDecorationBreak: 'clone' }}
            >
              {w.before}
            </span>
          </p>
          <span className="sr-only">{w.more}(으)로 이동</span>
        </div>
      </a>
    </li>
  )
}

/*
 * 카드 그림 칸 안의 작은 화면 예시 (흰 판 + 고정폭 숫자). 모두 장식이라 부모가 aria-hidden
 * live = 실제 동작 (마우스를 올렸을 때 · 터치 화면은 보였을 때). 평소에는 "돌아가고 있는" 작은 움직임만 (점 깜빡임 · 퍼지는 고리)
 *  - 요금: 평소 "실시간 계산" 점 깜빡임 → 거리 35 → 80km 로 바뀌며 금액이 공식대로 굴러감
 *  - 기사: 평소 "새 지원" 점 깜빡임 → 기사 A 선정, 나머지는 자동 거절(실제로 선정하면 다른 지원은 자동 거절됨)
 *  - 진행: 평소 하차 완료 점에 고리가 퍼짐 → 하차 완료 시각이 찍힘
 *  - 금액: 평소 "운송 중" → 끝난 뒤 금액이 같은 값으로 들어오고 "추가 요금 0원"
 * 움직임 줄이기면 깜빡임 · 고리 · 떠 있기 없음, 바뀔 때도 바로 바뀜
 */
const T_ART = 'transition-[opacity,translate,scale,background-color,color,border-color] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none'
const GLASS = 'rounded-2xl bg-white/85 text-left shadow-[0_12px_32px_rgb(25_31_40/0.10)] ring-1 ring-white/80 backdrop-blur-md'

function LiveDot({ label }) {
  // 토스식 "분석 중" 표시: 작은 바람개비(선 8개)가 돌고, 옆에 흐린 글자
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
      {label}
      <svg viewBox="0 0 16 16" width="14" height="14" className="motion-safe:animate-[spin_1.1s_steps(8)_infinite]" aria-hidden="true">
        {Array.from({ length: 8 }, (_, n) => (
          <line key={n} x1="8" y1="1.5" x2="8" y2="4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity={0.25 + n * 0.1} transform={`rotate(${n * 45} 8 8)`} />
        ))}
      </svg>
    </span>
  )
}

/*
 * 장면 바꾸기: 평소 장면(idle)은 위로 밀려 흐려지며 빠지고, 실제 동작 장면(hot)이 아래에서 튀어 오르며 들어옴.
 * 안쪽 줄은 stagger(줄 번호) 로 차례로 올라옴. 움직임 줄이기면 바로 바뀜
 */
function Scene({ live, idle, hot }) {
  return (
    <div className="relative h-[300px] w-full">
      <div className={`absolute inset-0 grid place-items-center transition-[opacity,translate,scale,filter] duration-500 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none ${live ? '-translate-y-8 scale-90 opacity-0 blur-[3px]' : 'opacity-100'}`}>{idle}</div>
      <div className={`absolute inset-0 grid place-items-center transition-[opacity,translate,scale] duration-700 ease-[cubic-bezier(.2,.9,.25,1.15)] motion-reduce:transition-none ${live ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-10 scale-95 opacity-0'}`}>{hot}</div>
    </div>
  )
}
const rise = (live, n) => ({
  className: `${T_ART} ${live ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`,
  style: { transitionDelay: live ? `${180 + n * 90}ms` : '0ms' },
})
const Check = ({ size = 12 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
const Bar = ({ w }) => <span className={`block h-2.5 rounded-full bg-slate-200/80 ${w}`} />

/*
 * 판 안의 작은 화면 예시. 모두 장식이라 부모가 aria-hidden
 * live = 실제 동작 (마우스를 올렸을 때 · 터치 화면은 보였을 때). 평소에는 "돌아가는 중" 장면
 *  - 요금: 평소 견적 입력 칸 + 계산 중 → 영수증이 튀어 오르고 합계가 0 에서 굴러 올라감 + "추가 요금 없음"
 *  - 기사: 평소 지원서 세 장 검토 중 → 기사 A 가 큰 카드로 선정, 나머지는 자동 거절 (선정하면 다른 지원이 자동 거절되는 실제 규칙)
 *  - 진행: 평소 경로 위를 트럭이 가는 중 → "하차가 완료되었습니다" 알림(실제 알림 제목) + 단계 전부 시각 + 완료 확인
 *  - 금액: 평소 운송 중 막대 → 요청 때 · 끝난 뒤 영수증 두 장이 겹치고 "추가 요금 0원" 도장
 */
function WhyArt({ k, live }) {
  if (k === 'fee') return <FeeArt live={live} />
  if (k === 'driver') return <Scene live={live} idle={<DriverIdle />} hot={<DriverHot live={live} />} />
  if (k === 'track') return <Scene live={live} idle={<TrackIdle />} hot={<TrackHot live={live} />} />
  return <Scene live={live} idle={<PriceIdle />} hot={<PriceHot live={live} />} />
}

function FeeArt({ live }) {
  const total = useCountTo(live ? WHY_FEE.total : 0, 900)
  const rows = [['기본 요금', WHY_FEE.base], ['거리 35km × 1,500원', WHY_FEE.distance], ['톤수 1톤 × 20,000원', WHY_FEE.tonnage], ['차종 · 화물 추가', 0]]
  const idle = (
    <div className={`${GLASS} w-full p-4`}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-slate-600">요금 확인</p>
        <LiveDot label="계산 중" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
        {[['출발', '경기 이천시'], ['도착', '서울 강남구'], ['거리', '35km'], ['차종 · 톤수', '카고 1톤']].map(([n, v]) => (
          <div key={n} className="rounded-lg bg-slate-50 px-2.5 py-2">
            <span className="block text-slate-500">{n}</span>
            <b className="block font-semibold text-slate-900">{v}</b>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-2"><Bar w="w-2/3" /><Bar w="w-1/2" /></div>
    </div>
  )
  const hot = (
    <div className="relative w-full">
      <div className={`${GLASS} p-4`}>
        <p className="text-[13px] font-semibold text-slate-600">예상 요금 · 카고 1톤 · 35km</p>
        <p className="mt-1 text-[30px] font-bold leading-none tabular-nums text-slate-900">{won(total)}</p>
        <dl className="mt-3 border-t-2 border-slate-900 pt-1 text-[12px]">
          {rows.map(([n, v], idx) => {
            const r = rise(live, idx)
            return (
              <div key={n} className={`flex justify-between border-b border-slate-200 py-1.5 last:border-b-0 ${r.className}`} style={r.style}>
                <dt className="text-slate-600">{n}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{won(v)}</dd>
              </div>
            )
          })}
        </dl>
      </div>
      <span className={`absolute -bottom-4 -right-3 inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-[12px] font-semibold text-white shadow-[0_8px_20px_rgb(25_31_40/0.25)] transition-[opacity,scale,rotate] duration-500 ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none ${live ? 'rotate-6 scale-100 opacity-100' : 'rotate-0 scale-50 opacity-0'}`} style={{ transitionDelay: live ? '650ms' : '0ms' }}>
        <Check />추가 요금 없음
      </span>
    </div>
  )
  return <Scene live={live} idle={idle} hot={hot} />
}

function DriverIdle() {
  return (
    <div className={`${GLASS} w-full space-y-2 p-4`}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-slate-600">지원한 기사님</p>
        <LiveDot label="검토 중" />
      </div>
      {['A', 'B', 'C'].map((n) => (
        <div key={n} className="flex items-center gap-2.5 rounded-lg bg-slate-50 px-2.5 py-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[12px] font-bold text-slate-700 ring-1 ring-slate-200">{n}</span>
          <span className="flex-1 space-y-1.5"><Bar w="w-16" /><Bar w="w-24" /></span>
          <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[12px] font-semibold text-emerald-700">조건 맞음</span>
        </div>
      ))}
    </div>
  )
}
function DriverHot({ live }) {
  const a = rise(live, 1)
  const b = rise(live, 3)
  return (
    <div className="w-full space-y-2.5">
      <div className={`${GLASS} p-4 ring-2 ring-indigo-300`}>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-indigo-700 text-[18px] font-bold text-white">A</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold text-slate-900">기사 A</span>
            <span className="block text-[12px] tabular-nums text-slate-600">카고 1톤 · 경기12바3456</span>
          </span>
        </div>
        <div className={`mt-3 flex flex-wrap gap-1.5 ${a.className}`} style={a.style}>
          {['조건 맞음', '면허 확인', '상차 시각 비어 있음'].map((t) => <span key={t} className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[12px] font-semibold text-emerald-700">{t}</span>)}
        </div>
        <span className={`mt-3 flex h-10 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 text-[14px] font-semibold text-white ${rise(live, 2).className}`} style={rise(live, 2).style}>
          <Check size={14} />선정했어요
        </span>
      </div>
      <div className={`flex items-center gap-2 rounded-xl bg-white/60 px-3 py-2 text-[12px] text-slate-600 ring-1 ring-white/70 ${b.className}`} style={b.style}>
        <span className="flex -space-x-1.5">
          {['B', 'C'].map((n) => <span key={n} className="grid h-6 w-6 place-items-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600 ring-2 ring-white">{n}</span>)}
        </span>
        나머지 지원은 자동 거절돼요
      </div>
    </div>
  )
}

function TrackIdle() {
  return (
    <div className={`${GLASS} w-full p-4`}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-slate-600">진행 상황</p>
        <LiveDot label="운송 중" />
      </div>
      <div className="mt-4 flex items-center justify-between text-[12px] font-semibold text-slate-900">
        <span>경기 이천시</span><span>서울 강남구</span>
      </div>
      {/* 경로 줄 위를 트럭(점)이 감 — 위치가 아니라 "가는 중"이라는 그림 */}
      <div className="relative mt-2 h-2 rounded-full bg-indigo-100">
        <span className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-indigo-700" />
        <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-indigo-700 shadow motion-safe:animate-[why-drive_3.2s_ease-in-out_infinite]" style={{ left: '50%' }} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
        {[['출발', '09:10', true], ['상차', '09:40', true], ['하차', '예정 11:20', false]].map(([n, t, done]) => (
          <div key={n} className={`rounded-lg px-2 py-2 ${done ? 'bg-indigo-50' : 'bg-slate-50'}`}>
            <span className={`block font-semibold ${done ? 'text-indigo-700' : 'text-slate-500'}`}>{n}</span>
            <span className="block tabular-nums text-slate-700">{t}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
function TrackHot({ live }) {
  const steps = [['출발', '09:10'], ['상차 완료', '09:40'], ['하차 완료', '11:18']]
  return (
    <div className="relative w-full pt-[60px]">
      {/* 위에서 내려오는 알림 (화주가 실제로 받는 알림 제목) */}
      <div className={`absolute inset-x-2 top-0 z-10 flex items-center gap-2.5 rounded-xl bg-slate-900 px-3 py-2.5 text-white shadow-[0_12px_28px_rgb(25_31_40/0.3)] transition-[opacity,translate] duration-500 ease-[cubic-bezier(.2,.9,.25,1.15)] motion-reduce:transition-none ${live ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0'}`} style={{ transitionDelay: live ? '350ms' : '0ms' }}>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-500"><Check size={14} /></span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold">하차가 완료되었습니다</span>
          <span className="block text-[11px] text-slate-300">방금 · 인수자 홍길동</span>
        </span>
      </div>
      <div className={`${GLASS} p-4`}>
        <ol>
          {steps.map(([n, t], idx) => {
            const r = rise(live, idx + 2)
            return (
              <li key={n} className={`relative flex items-center gap-3 pb-3 last:pb-0 ${r.className}`} style={r.style}>
                {idx < steps.length - 1 && <span className="absolute left-[7px] top-4 h-full w-0.5 bg-indigo-700" />}
                <span className="relative grid h-4 w-4 shrink-0 place-items-center rounded-full bg-indigo-700 text-white"><Check size={9} /></span>
                <span className="flex-1 text-[14px] font-semibold text-slate-900">{n}</span>
                <span className="text-[13px] tabular-nums text-slate-600">{t}</span>
              </li>
            )
          })}
        </ol>
        <span className={`mt-3 flex h-10 items-center justify-center rounded-lg bg-indigo-700 text-[14px] font-semibold text-white ${rise(live, 5).className}`} style={rise(live, 5).style}>완료 확인하기</span>
      </div>
    </div>
  )
}

function PriceIdle() {
  return (
    <div className={`${GLASS} w-full p-4`}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-slate-600">요청할 때 본 금액</p>
        <LiveDot label="운송 중" />
      </div>
      <p className="mt-1 text-[26px] font-bold leading-none tabular-nums text-slate-900">{won(WHY_FEE.total)}</p>
      <div className="step-flow mt-4 h-2 rounded-full bg-[linear-gradient(90deg,var(--color-indigo-100),var(--color-indigo-400),var(--color-indigo-100))] bg-[length:40%_100%] bg-no-repeat motion-safe:animate-[step-flow_1.6s_linear_infinite]" />
      <div className="mt-4 space-y-2"><Bar w="w-3/4" /><Bar w="w-1/2" /></div>
    </div>
  )
}
function PriceHot({ live }) {
  const paper = 'absolute inset-x-3 rounded-2xl bg-white p-4 text-left shadow-[0_12px_32px_rgb(25_31_40/0.14)] ring-1 ring-slate-200/70 transition-[translate,rotate,opacity] duration-700 ease-[cubic-bezier(.2,.9,.25,1.15)] motion-reduce:transition-none'
  return (
    <div className="relative h-[230px] w-full">
      <div className={`${paper} top-0 ${live ? '-translate-x-2 -rotate-6 opacity-100' : 'rotate-0 opacity-0'}`} style={{ transitionDelay: live ? '120ms' : '0ms' }}>
        <p className="text-[12px] font-semibold text-slate-500">요청할 때</p>
        <p className="mt-0.5 text-[22px] font-bold tabular-nums text-slate-900">{won(WHY_FEE.total)}</p>
      </div>
      <div className={`${paper} top-[86px] ${live ? 'translate-x-2 rotate-3 opacity-100' : 'rotate-0 opacity-0'}`} style={{ transitionDelay: live ? '260ms' : '0ms' }}>
        <p className="text-[12px] font-semibold text-slate-500">운송 끝난 뒤</p>
        <p className="mt-0.5 text-[22px] font-bold tabular-nums text-slate-900">{won(WHY_FEE.total)}</p>
        <p className="mt-1 text-[12px] text-slate-600">기본 · 거리 · 톤수 그대로</p>
      </div>
      {/* 도장 */}
      <span className={`absolute bottom-1 right-1 grid h-[84px] w-[84px] place-items-center rounded-full border-[3px] border-indigo-700 bg-white/90 text-center text-[13px] font-bold leading-tight text-indigo-700 shadow-[0_6px_16px_rgb(25_31_40/0.15)] transition-[opacity,scale,rotate] duration-300 ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none ${live ? '-rotate-12 scale-100 opacity-100' : 'rotate-0 scale-150 opacity-0'}`} style={{ transitionDelay: live ? '700ms' : '0ms' }}>
        추가 요금<br />0원
      </span>
    </div>
  )
}

/** 왼쪽 글 + 오른쪽 기사 앱 데모.
 * PC: 토스식 스크롤 이야기 (네 화면). 스크롤한 만큼 왼쪽 장점 줄이 하나씩 밝아지고, 휴대폰은 그 줄에 맞는 장면을 보여 줌 (DriverPreview chapter). 줄을 누르면 그 자리로
 * 휴대폰 · 태블릿: 데모는 멈춘 한 장면, 그 장면에 맞는 줄이 밝아짐 (DriverPreview onBeat) */
function DriverSection() {
  const [beat, setBeat] = useState(null)
  const secRef = useRef(null)
  const desk = useDesktop()
  const step = useScrollStep(secRef, DRIVER_POINTS.length, desk)
  const active = desk ? step : beat
  const go = (n) => { if (secRef.current) scrollToSmooth(stepTop(secRef.current, n)) }
  return (
    <Stage id="driver" steps={DRIVER_POINTS.length} sectionRef={secRef} className="overflow-x-clip bg-gradient-to-b from-indigo-50 to-peach-50 text-slate-900">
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
              const on = active === n
              const body = (
                <>
                  {/* 지금 데모 장면에 맞는 줄: 왼쪽 막대 (색만으로 구분하지 않게 굵기 · 바탕도 같이) */}
                  <span aria-hidden="true" className={`absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-full bg-indigo-600 transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${on ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'}`} />
                  <span className={`mt-1 transition-colors duration-300 motion-reduce:transition-none ${on ? 'text-indigo-700' : 'text-slate-400'}`}><IconCheckSmall /></span>
                  {t}
                </>
              )
              const cls = `relative flex w-full gap-3 rounded-lg py-1.5 pl-4 pr-2 text-left transition-colors duration-300 motion-reduce:transition-none ${on ? 'bg-white font-semibold text-slate-900' : 'text-slate-600'}`
              return (
                <li key={t}>
                  {desk ? (
                    <button type="button" onClick={() => go(n)} aria-current={on ? 'step' : undefined} className={`${cls} ${on ? '' : 'hover:text-slate-900'} ${FOCUS} focus-visible:ring-offset-indigo-50`}>{body}</button>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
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
        <Suspense fallback={<div className="min-h-[616px]" aria-hidden="true" />}><DriverPreview onBeat={setBeat} chapter={desk ? step : undefined} /></Suspense>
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
