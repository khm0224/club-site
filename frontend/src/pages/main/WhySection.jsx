import { useRef, useState } from 'react'
import { FOCUS } from '../../components/common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { won } from '../../utils/format'
import { H2, LEAD, EYEBROW, calcFee, useCountTo, useInView } from './shared'
import Stage from './Stage'
import Reveal from './Reveal'

/* 메인 ② 왜 화물잇다 (MainPage 에서 나눔) */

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

export default function WhySection() {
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
