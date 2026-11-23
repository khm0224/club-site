import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, PauseToggle } from '../components/common/ui'
import { estimateFee } from '../api/requestApi'
import TruckPhoto from '../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../components/trucks/truckImages'
import { useReducedMotion } from '../utils/useReducedMotion'
import ProgressPreview from '../components/landing/ProgressPreview'
import PublicHeader from '../components/layout/PublicHeader'
import { errorMessage } from '../api/axios'
import { VEHICLE_TYPES, won } from '../utils/format'
import { STATUS_TONE, statusLabel } from '../components/company/office'
import { TONNAGE_OPTIONS, BTN, WRAP, FEE, calcFee, useCountTo } from './main/shared'
import { IconCheckTiny, IconCheckSmall, IconAlert } from './main/icons'
import SiteFooter from './main/SiteFooter'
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

const NAV = [
  { href: '#how', label: '이용 방법' },
  { href: '#progress', label: '진행 상황' },
  { href: '#fee', label: '요금 안내' },
  { href: '#vehicle', label: '차량 안내' },
  { href: '#driver', label: '기사님' },
]

export default function MainPage() {
  useQuickAnchorJump()
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <PublicHeader links={NAV} />
      <SideNav />

      {/* 첫 화면: 히어로 + 신뢰 포인트가 화면 높이(헤더 제외)에 딱 맞게 끝남 */}
      <div id="top" className="flex min-h-[calc(100svh-4rem)] flex-col">
      {/* ① 히어로 + 요금 검색 */}
      <section className="flex flex-1 items-center bg-gradient-to-b from-indigo-50 via-white to-white">
        <div className={`${WRAP} grid w-full items-center gap-x-10 gap-y-8 py-12 sm:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:py-10`}>
          {/* 휴대폰: 문구 → 요금 검색 → 그림 / PC: 문구 | 그림, 아래 요금 검색
              첫 화면은 Reveal 없이 처음부터 보이게 (첫 그림 · LCP가 JS를 기다리지 않게). 등장 연출은 아래 섹션부터 */}
          <div className="order-1">
            <p className="text-lg font-semibold text-indigo-700">화주와 화물차 기사님을 바로 잇는 운송 서비스</p>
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

      {/* ② 신뢰 포인트: 아이콘 상자 없이 운송장 칸처럼 위 굵은 선 + 글 */}
      <section className="bg-page">
        <ul className={`${WRAP} grid gap-x-10 gap-y-7 py-10 sm:grid-cols-2 lg:grid-cols-4`}>
          {[
            { t: '요금 공식 공개', d: '거리 · 톤수 · 차종에 정해진 추가만 더해요' },
            { t: '숨은 요금 없음', d: '요청할 때 본 금액 그대로예요' },
            { t: '골라서 맡기기', d: '지원한 기사님 중에서 고르고, 수락하면 확정돼요' },
            { t: '진행 상황 공개', d: '출발 · 상차 · 하차가 시각과 함께 보여요' },
          ].map((p) => (
            <li key={p.t} className="border-t-2 border-slate-900 pt-4">
              <span className="block text-lg font-bold">{p.t}</span>
              <span className="mt-1 block text-[15px] text-slate-600">{p.d}</span>
            </li>
          ))}
        </ul>
      </section>

      </div>

      {/* ③ 이용 방법: 스크롤하는 만큼 재생되는 영상 (이미지 시퀀스) */}
      <ScrollFilm />

      {/* ③-2 진행 상황: 로그인 후 화주 요청 상세 윗부분 미리보기 (문구는 detailText nowText · stepsOf 그대로) */}
      <ProgressPreview />

      {/* ④ 요금 안내: 왼쪽 요금표 + 오른쪽 직접 계산 */}
      <section id="fee" className="bg-white">
        <div className={`${WRAP} grid gap-14 py-20 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-20 lg:py-28`}>
          <Reveal>
            <h2 className="text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
              요금은
              <br />
              공식 하나로 정해져요
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">협의나 흥정 없이, 같은 조건이면 누가 요청해도 같은 금액이에요.</p>

            {/* 운송장 요금표: 기본 공식 3줄 + 해당될 때만 더하는 4줄. 단위는 흐리게, 금액은 굵게 오른쪽 정렬 */}
            <dl className="mt-10 border-t-2 border-slate-900">
              {[
                ['기본 요금', '', won(FEE.base)],
                ['거리', '1km당', won(FEE.perKm)],
                ['톤수', '1톤당', won(FEE.perTon)],
              ].map(([k, unit, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-6 border-b border-slate-200 py-4">
                  <dt className="text-[17px] font-medium text-slate-800">{k}</dt>
                  <dd className="tabular-nums">
                    {unit && <span className="mr-2 text-[15px] text-slate-500">{unit}</span>}
                    <span className="text-[18px] font-bold text-slate-900">{v}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-7 text-[15px] font-semibold text-slate-700">해당될 때만 더해요</p>
            <dl className="mt-2 border-t border-slate-300">
              {[
                ['윙바디 차량', `+${won(FEE.vehicle.WING_BODY)}`],
                ['냉장탑차 · 냉동탑차 차량', `+${won(FEE.vehicle.REFRIGERATED)}`],
                ['냉장·냉동 화물', `+${won(FEE.cargo.COLD)}`],
                ['파손 주의 화물', `+${won(FEE.cargo.FRAGILE)}`],
                ['경유지 1곳당', `+${won(FEE.stop)}`],
                ['긴급 운송', `기본 · 거리 · 톤수 요금의 +${FEE.urgentPercent}%`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-6 border-b border-slate-200 py-3">
                  <dt className="text-[16px] text-slate-700">{k}</dt>
                  <dd className="text-[17px] font-semibold tabular-nums text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[15px] text-slate-600">모두 더한 뒤 100원 단위로 올려요. 냉장 · 냉동 화물이면 파손 주의 추가는 붙지 않아요. 왕복은 거리 요금을 {FEE.roundTripDiscountPercent}% 깎고, 왕복의 실제 도착지에는 경유 추가가 붙지 않아요. 긴급 추가는 왕복 할인 뒤 금액으로 계산하고, 차종 · 화물 추가에는 붙지 않아요. 이 외의 추가 요금은 없어요.</p>
            <p className="mt-2 text-[15px] text-slate-600">요청할 때는 주소로 도로 거리를 계산해요. 차가 여러 대면 화물은 운임이 적게 나오게 나눠요.</p>
          </Reveal>

          <Reveal delay={120}>
            <Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}><FeePlayground /></Suspense>
          </Reveal>
        </div>
      </section>

      {/* ⑤ 차량 안내 */}
      <section id="vehicle" className="bg-page">
        <div className={`${WRAP} py-20 lg:py-28`}>
          <Reveal className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-20">
            <h2 className="text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">화물에 맞는 차를 고르세요</h2>
            <p className="max-w-md text-lg leading-relaxed text-slate-600 lg:text-right">요청은 모든 기사님에게 보이고, 고른 차종에 톤수가 맞는 차를 가진 기사님만 지원할 수 있어요. 차종은 카고 · 탑차 · 윙바디 · 냉장탑차 · 냉동탑차 5가지예요.</p>
          </Reveal>
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              { name: '카고', type: 'CARGO', d: '적재함 위가 열린 기본 화물차예요.', fit: '일반 화물, 팔레트, 건축 자재' },
              { name: '탑차 · 윙바디', type: 'WING_BODY', d: '탑차는 지붕과 옆면이 막힌 상자형, 윙바디는 옆면이 날개처럼 열려요.', fit: '박스 대량 운송, 지게차 상하차(윙바디)' },
              { name: '냉장탑차 · 냉동탑차', type: 'REFRIGERATED', d: '냉장탑차는 0~10℃, 냉동탑차는 영하로 유지해요. 냉동탑차는 냉장도 돼요.', fit: '냉장, 냉동 식품' },
            ].map((v, i) => (
              <Reveal as="li" key={v.name} delay={i * 100}>
                <VehicleCard v={v} />
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ⑥ 기사님 */}
      <section id="driver" data-tone="dark" className="overflow-hidden bg-slate-900 text-white">
        <div className={`${WRAP} grid gap-16 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-20 lg:py-28`}>
          <Reveal>
            <p className="text-lg font-semibold text-indigo-300">기사님이신가요?</p>
            <h2 className="mt-3 text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
              내 차에 맞는 일을
              <br />
              골라서 지원하세요
            </h2>
            <ul className="mt-8 space-y-4 text-lg text-slate-200">
              {[
                '운임이 먼저 보여서, 보고 고르면 돼요',
                '내 차종과 톤수로 지원할 수 있는 일인지 바로 알려줘요',
                '다음 할 일은 늘 같은 자리 큰 버튼 하나로 처리해요',
                '쉬는 날은 운행을 꺼 두면 돼요',
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-1 text-indigo-300"><IconCheckSmall /></span>
                  {t}
                </li>
              ))}
            </ul>
            <Link to="/signup?role=DRIVER" className={`${BTN} mt-10 h-14 bg-white px-7 text-lg text-slate-900 hover:bg-slate-100 active:bg-slate-200 focus-visible:ring-offset-slate-900`}>
              기사로 가입하기
            </Link>
            <p className="mt-4 text-[15px] text-slate-400">휴대폰으로 쓰기 좋게 만들었어요. 운행 중에는 큰 버튼과 길찾기 · 전화로 처리해요.</p>
          </Reveal>
          {/* 휴대폰은 자체 등장 연출(아래에서 솟아오름)이 있어서 Reveal로 감싸지 않음 */}
          <Suspense fallback={<div className="min-h-[560px]" aria-hidden="true" />}><DriverPreview /></Suspense>
        </div>
      </section>

      {/* ⑦ 마무리: 운송장 모양 판 (본문 | 절취선 | 떼어 가는 쪽에 버튼) — 프린터에서 영수증처럼 뽑혀 나옴 */}
      <section className="bg-white">
        <div className={`${WRAP} py-20 lg:py-28`}>
          <ReceiptPrint className="relative overflow-hidden bg-indigo-800 text-white lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="p-8 pb-12 sm:p-12 sm:pb-14 lg:p-14 lg:pb-16">
              {/* 출력 정보 줄 (영수증 머리) */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-indigo-400/50 pb-3 font-mono text-[14px] tracking-wide text-indigo-200">
                <span>NO. HWM-0001 · 견적 예시</span>
                <span>화물잇다 요금표 기준</span>
              </div>
              <p className="text-[15px] font-semibold text-indigo-200">화물잇다 운송장 · 견적</p>
              <h2 className="mt-3 text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
                첫 운송,
                <br />
                요금부터 확인해 보세요
              </h2>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-indigo-100">가입하고 본인인증(회사는 사업자 확인까지)을 마치면, 몇 분 안에 첫 요청을 올릴 수 있어요. 요금을 보고 마음에 들 때 요청하면 돼요.</p>
              {/* 요금 줄: 영수증처럼 항목 · 점선 · 금액 */}
              <dl className="mt-9 max-w-md space-y-2.5 border-t border-dashed border-indigo-400/50 pt-5 text-[16px] text-indigo-100">
                {[
                  ['기본 요금', won(FEE.base)],
                  ['거리 1km당', won(FEE.perKm)],
                  ['톤수 1톤당', won(FEE.perTon)],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-baseline gap-3">
                    <dt className="shrink-0">{k}</dt>
                    <span className="mb-1 flex-1 border-b-2 border-dotted border-indigo-400/50" aria-hidden="true" />
                    <dd className="shrink-0 font-bold tabular-nums text-white">{v}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-indigo-400/50 pt-3">
                  <dt className="font-semibold text-white">숨은 요금</dt>
                  <dd className="font-bold text-white">없음</dd>
                </div>
              </dl>
              {/* 바코드 */}
              <div className="mt-8 flex items-end gap-4 text-white/90">
                <Barcode className="h-10 w-48" />
                <span className="pb-0.5 font-mono text-[14px] tracking-[0.2em] text-indigo-200">HWM 0001 2026</span>
              </div>
            </div>

            {/* 절취선 + 떼어 가는 쪽 */}
            <div className="relative flex flex-col justify-center gap-3 border-t-2 border-dashed border-indigo-400/50 bg-indigo-900/40 p-8 sm:p-12 lg:border-l-2 lg:border-t-0 lg:p-10">
              {/* 절취선 양 끝 반원 홈 (섹션 바탕색) */}
              <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-white lg:hidden" aria-hidden="true" />
              <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-white lg:hidden" aria-hidden="true" />

              <p className="text-[14px] font-semibold text-indigo-200">지금 바로</p>
              <Link to="/signup?role=COMPANY" className={`${BTN} h-14 w-full bg-white text-lg text-indigo-800 hover:bg-indigo-50 active:bg-indigo-100 focus-visible:ring-white focus-visible:ring-offset-indigo-800`}>화주로 가입하기</Link>
              <a href="#top-search" className={`${BTN} h-14 w-full border border-indigo-300 text-lg text-white hover:bg-white/10 active:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-indigo-800`}>요금 먼저 확인하기</a>
              <p className="mt-1 text-[14px] text-indigo-200">로그인하지 않아도 요금은 볼 수 있어요.</p>
            </div>
          </ReceiptPrint>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}

/* ───────────── 공통 훅 ───────────── */


/** 운송장 출력: 위에 프린터 투입구, 판이 위에서부터 한 줄씩 끊기듯 인쇄되어 나옴 (인쇄 헤드 빛이 함께 내려감)
 * 화면에 들어올 때마다 다시 출력. 움직임 줄이기면 처음부터 다 보임. 출력 중엔 프린터 불이 깜빡
 * 안쪽 버튼 · 링크에 키보드 포커스가 들어오면 출력을 기다리지 않고 바로 다 보여 줌 (잘린 채로 포커스되지 않게) */
function ReceiptPrint({ className = '', children }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState(() => (reduce ? 'done' : 'wait')) // 'wait' | 'print' | 'done'

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setPhase((p) => (p === 'wait' ? 'print' : p))
        else setPhase('wait') // 화면 밖으로 나가면 다시 감아 둠
      },
      { rootMargin: '-10% 0px -10% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  const shown = reduce ? 'done' : phase
  return (
    <div ref={ref} className="relative" onFocus={() => setPhase('done')}>
      {/* 프린터 본체: 윗면 하이라이트 · 이름표 · 상태등 · 아래 배출구 */}
      <div className="relative z-20 -mx-2 rounded-2xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 px-5 pb-3 pt-2.5 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] sm:-mx-4 sm:px-7" aria-hidden="true">
        <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.12em] text-slate-400">
          <span>HWAMUL·ITDA&nbsp;&nbsp;WAYBILL PRINTER</span>
          <span className="flex items-center gap-2">
            <span className={shown === 'print' ? 'text-emerald-300' : 'text-slate-400'}>{shown === 'print' ? 'PRINTING' : shown === 'done' ? 'READY' : 'STANDBY'}</span>
            <span className={`h-2 w-2 rounded-full ${shown === 'print' ? 'receipt-led bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.7)]' : shown === 'done' ? 'bg-emerald-400' : 'bg-slate-600'}`} />
          </span>
        </div>
        {/* 배출구 */}
        <div className="mt-2 h-2.5 rounded-full bg-black shadow-[inset_0_2px_3px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.08)]" />
      </div>
      <div
        className={`receipt-paper relative -mt-2.5 ${shown === 'print' ? 'receipt-print' : shown === 'wait' ? 'receipt-wait' : ''}`}
        onAnimationEnd={(e) => e.target === e.currentTarget && setPhase('done')}
      >
        <div className={`receipt-edge ${className}`}>{children}</div>
        {/* 배출구 바로 아래 그늘 (종이가 기기 밑에서 나오는 느낌) */}
        <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-black/35 to-transparent" aria-hidden="true" />
        {shown === 'print' && <span className="receipt-head" aria-hidden="true" />}
      </div>
    </div>
  )
}

/** 바코드 (모양만, 고정 무늬) */
const BARS = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1]
// 막대 시작 위치를 미리 계산 (렌더 중에 값을 바꾸지 않게)
const BAR_X = BARS.reduce((acc, w, i) => [...acc, i === 0 ? 0 : acc[i - 1] + BARS[i - 1]], [])
const BAR_W = BARS.reduce((a, w) => a + w, 0)
function Barcode({ className = '' }) {
  return (
    <svg viewBox={`0 0 ${BAR_W} 40`} preserveAspectRatio="none" className={className} fill="currentColor" aria-hidden="true">
      {BARS.map((w, i) => (i % 2 === 0 ? <rect key={i} x={BAR_X[i]} y="0" width={w} height="40" /> : null))}
    </svg>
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

/** 차량 카드: 컨셉 보드 화물차 사진. 마우스를 올리면 차가 살짝 앞으로 나옴 (transform만) */
function VehicleCard({ v }) {
  return (
    <div className="group h-full overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(15,23,42,0.10)] motion-reduce:transition-none">
      {/* 사진 높이가 차종마다 달라서 칸 높이를 고정하고 바닥에 맞춤 → 아래 글자 줄이 카드끼리 맞음 */}
      <div className="relative flex h-[230px] items-end justify-center bg-gradient-to-b from-sky-50 to-indigo-50 px-6 pb-5">
        <TruckPhoto
          type={v.type}
          imgClassName="max-h-[190px] !w-auto mx-auto"
          className="w-full max-w-[360px] transition-transform duration-500 ease-out group-hover:-translate-x-2 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:transform-none"
        />
      </div>
      <div className="p-6">
        <h3 className="text-2xl font-bold">{v.name}</h3>
        <p className="mt-2 text-[17px] text-slate-700">{v.d}</p>
        <p className="mt-4 text-[15px] text-slate-600">
          <span className="font-semibold text-slate-900">이런 화물에</span> {v.fit}
        </p>
      </div>
    </div>
  )
}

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
      <div className="absolute inset-x-0 bottom-6 top-8 overflow-hidden rounded-[32px] bg-gradient-to-b from-indigo-50 to-white ring-1 ring-slate-200/70">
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
    const targetY = (el) => {
      const top = window.scrollY + el.getBoundingClientRect().top
      const header = top < window.scrollY ? (document.querySelector('header')?.offsetHeight ?? 64) : 0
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

/* ───────────── 왼쪽 섹션 내비 (토스식) ─────────────
 * 평소: 흐린 짧은 선들. 현재 섹션 선만 길고 진하게.
 * 선 하나에 마우스를 올리면: 그 선이 길어지고 옆에 작은 선 아이콘(택배 상자, 현재 섹션은 트럭) + 이름이 살짝 나타남. 누르면 이동.
 * 어두운 섹션 위에서는 흰색. 1440px 이상 화면에서만 보임. */
const SECTIONS = [
  { id: 'top', label: '처음으로' },
  { id: 'how', label: '이용 방법' },
  { id: 'progress', label: '진행 상황' },
  { id: 'fee', label: '요금 안내' },
  { id: 'vehicle', label: '차량 안내' },
  { id: 'driver', label: '기사님' },
]

const WIDE_MQ = '(min-width: 1440px)'

function SideNav() {
  const [active, setActive] = useState('top')
  const [dark, setDark] = useState(false)
  // 1440px 미만에서는 내비가 숨어 있으므로(hidden) 현재 구간 · 배경 색 계산을 아예 등록하지 않음
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_MQ).matches)
  useEffect(() => {
    const mq = window.matchMedia(WIDE_MQ)
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  // 지금 구간을 따로 표시하지 않음 (선 · 이름 모두 마우스를 올린 항목만). 화면 읽기용 aria-current 만 유지
  useEffect(() => {
    if (!wide) return
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    // 판 없이 선만 (선 색으로 가독성). 내비 바로 뒤가 어두운 구간(data-tone="dark")인지 스크롤할 때마다 확인 → 마지막 운송장 · 바닥글 등 목록에 없는 구간에서도 맞는 색
    let raf = 0
    const check = () => {
      raf = 0
      const under = document.elementsFromPoint(8, window.innerHeight / 2).find((n) => !n.closest('[data-side-nav]'))
      setDark(!!under?.closest('[data-tone="dark"]'))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check) }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [wide])

  return (
    <nav
      data-side-nav
      aria-label="섹션 이동"
      className="fixed left-6 top-1/2 z-30 hidden -translate-y-1/2 min-[1440px]:block"
    >
      <ol className="flex flex-col">
        {SECTIONS.map((s) => {
          const on = s.id === active
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={on ? 'location' : undefined}
                className="group/item flex h-7 items-center gap-2.5 rounded outline-none"
              >
                <span
                  aria-hidden="true"
                  className={`block h-[2px] w-4 rounded-full transition-[width,background-color] duration-300 ease-out group-hover/item:w-7 group-focus-visible/item:w-7 motion-reduce:transition-none ${dark ? 'bg-white/45 group-hover/item:bg-white' : 'bg-slate-400 group-hover/item:bg-slate-900'}`}
                />
                <span
                  className={`flex -translate-x-1 items-center gap-1.5 whitespace-nowrap text-sm font-semibold opacity-0 transition-[opacity,translate] duration-200 ease-out group-hover/item:translate-x-0 group-hover/item:opacity-100 group-focus-visible/item:translate-x-0 group-focus-visible/item:opacity-100 motion-reduce:transition-none ${dark ? 'text-white' : 'text-slate-900'}`}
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
