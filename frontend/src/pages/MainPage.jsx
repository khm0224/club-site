import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import PublicHeader from '../components/layout/PublicHeader'
import { Logo, FOCUS, Dropdown, Segment, PauseToggle } from '../components/common/ui'
import { estimateFee } from '../api/requestApi'
import { CargoTruck, WingTruck, ColdTruck } from '../components/trucks/TruckArt'
import { useHoverTimeline } from '../components/trucks/useHoverTimeline'
import TrackPreview from '../components/landing/TrackPreview'
import { errorMessage } from '../api/axios'
import { VEHICLE_TYPES, SHIPMENT_STATUS, DISPATCH_STATUS, won } from '../utils/format'

/*
 * 메인 (design.md 4.1)
 * 주 사용자: 사무실 PC로 들어오는 화주 담당자 → "얼마야? → 믿을 만해? → 어떻게 진행돼?" 순서로 답한다.
 * 보조 사용자: 휴대폰으로 들어오는 기사 → 아래쪽 기사 섹션에서 큰 글씨로.
 */

const NAV = [
  { href: '#how', label: '이용 방법' },
  { href: '#track', label: '실시간 위치' },
  { href: '#fee', label: '요금 안내' },
  { href: '#vehicle', label: '차량 안내' },
  { href: '#driver', label: '기사님' },
]

// 백엔드 FeeCalculator.java 상수와 같은 값. 바뀌면 같이 고칩니다.
const FEE = { base: 50000, perKm: 1500, perTon: 20000 }
const TONNAGE_OPTIONS = ['1', '2.5', '5'].map((t) => ({ value: t, label: `${t}톤` }))

const BTN = `inline-flex items-center justify-center rounded-xl font-semibold transition-colors motion-reduce:transition-none ${FOCUS}`
const WRAP = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'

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
          {/* 휴대폰: 문구 → 요금 검색 → 그림 / PC: 문구 | 그림, 아래 요금 검색 */}
          <Reveal className="order-1">
            <p className="text-lg font-semibold text-indigo-700">화주와 화물차 기사님을 바로 잇는 운송 서비스</p>
            <h1 className="mt-3 text-[40px] font-bold leading-[1.2] tracking-[-0.02em] sm:text-[52px] xl:text-[60px]">
              화물 요금,
              <br />
              전화 말고 바로 확인하세요
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl">
              출발지와 도착지, 차종만 넣으면 요금이 바로 나와요. 요청하면 조건이 맞는 기사님이 직접 수락합니다.
            </p>
          </Reveal>
          <Reveal delay={120} className="order-3 lg:order-2">
            <HeroArt />
          </Reveal>
          <Reveal delay={200} className="order-2 lg:order-3 lg:col-span-2">
            <FareSearch />
          </Reveal>
        </div>
      </section>

      {/* ② 신뢰 포인트: 아이콘 상자 없이 운송장 칸처럼 위 굵은 선 + 글 */}
      <section className="bg-page">
        <ul className={`${WRAP} grid gap-x-10 gap-y-7 py-10 sm:grid-cols-2 lg:grid-cols-4`}>
          {[
            { t: '요금 공식 공개', d: '거리, 톤수, 차종으로만 계산해요' },
            { t: '추가 요금 없음', d: '요청할 때 본 금액 그대로예요' },
            { t: '기사 직접 수락', d: '차종과 톤수가 맞는 기사님만 수락해요' },
            { t: '진행 상황 실시간', d: '출발, 상차, 하차와 위치가 바로 보여요' },
          ].map((p, i) => (
            <Reveal as="li" key={p.t} delay={i * 80} className="border-t-2 border-slate-900 pt-4">
              <span className="block text-lg font-bold">{p.t}</span>
              <span className="mt-1 block text-[15px] text-slate-600">{p.d}</span>
            </Reveal>
          ))}
        </ul>
      </section>

      </div>

      {/* ③ 이용 방법: 스크롤하는 만큼 재생되는 영상 (이미지 시퀀스) */}
      <ScrollFilm />

      {/* ③-2 실시간 위치: 로그인 후 대시보드 미리보기 (지도 강조) */}
      <TrackPreview />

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
                ['기본 요금', '', '50,000원'],
                ['거리', '1km당', '1,500원'],
                ['톤수', '1톤당', '20,000원'],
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
                ['윙바디 차량', '+10,000원'],
                ['냉동탑차 차량', '+30,000원'],
                ['냉장·냉동 화물', '+20,000원'],
                ['파손 주의 화물', '+15,000원'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-6 border-b border-slate-200 py-3">
                  <dt className="text-[16px] text-slate-700">{k}</dt>
                  <dd className="text-[17px] font-semibold tabular-nums text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[15px] text-slate-600">모두 더한 뒤 100원 단위로 올려요. 이 외의 추가 요금은 없어요.</p>
          </Reveal>

          <Reveal delay={120}>
            <FeePlayground />
          </Reveal>
        </div>
      </section>

      {/* ⑤ 차량 안내 */}
      <section id="vehicle" className="bg-page">
        <div className={`${WRAP} py-20 lg:py-28`}>
          <Reveal className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-20">
            <h2 className="text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">화물에 맞는 차를 고르세요</h2>
            <p className="max-w-md text-lg leading-relaxed text-slate-600 lg:text-right">요청할 때 차종을 고르면, 그 차를 가진 기사님에게만 보여요. 카드에 마우스를 올려 보세요.</p>
          </Reveal>
          <ul className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              { name: '카고', Art: CargoTruck, d: '적재함 위가 열린 기본 화물차예요.', fit: '일반 화물, 팔레트, 건축 자재' },
              { name: '윙바디', Art: WingTruck, d: '적재함 옆면이 날개처럼 열려요.', fit: '지게차 상하차, 박스 대량 운송' },
              { name: '냉동탑차', Art: ColdTruck, d: '적재함 온도를 낮게 유지해요.', fit: '냉장, 냉동 식품' },
            ].map((v, i) => (
              <Reveal as="li" key={v.name} delay={i * 100}>
                <VehicleCard v={v} />
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ⑥ 기사님 */}
      <section id="driver" className="overflow-hidden bg-slate-900 text-white">
        <div className={`${WRAP} grid gap-16 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-20 lg:py-28`}>
          <Reveal>
            <p className="text-lg font-semibold text-indigo-300">기사님이신가요?</p>
            <h2 className="mt-3 text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
              내 차에 맞는 일만
              <br />
              골라서 받으세요
            </h2>
            <ul className="mt-8 space-y-4 text-lg text-slate-200">
              {[
                '운임이 먼저 보여서, 보고 고르면 돼요',
                '내 차종과 톤수로 할 수 있는 일인지 바로 알려줘요',
                '출발, 상차, 하차는 버튼 하나로 처리해요',
                '쉬는 날은 배차 받기를 꺼두면 돼요',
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
            <p className="mt-4 text-[15px] text-slate-400">휴대폰으로 쓰기 좋게 만들었어요. 운행 중에도 버튼 하나로 처리해요.</p>
          </Reveal>
          {/* 휴대폰은 자체 등장 연출(아래에서 솟아오름)이 있어서 Reveal로 감싸지 않음 */}
          <DriverPreview />
        </div>
      </section>

      {/* ⑦ 마무리: 운송장 모양 판 (본문 | 절취선 | 떼어 가는 쪽에 버튼) — 프린터에서 영수증처럼 뽑혀 나옴 */}
      <section className="bg-white">
        <div className={`${WRAP} py-20 lg:py-28`}>
          <ReceiptPrint className="relative overflow-hidden bg-indigo-800 text-white lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="p-8 pb-12 sm:p-12 sm:pb-14 lg:p-14 lg:pb-16">
              {/* 출력 정보 줄 (영수증 머리) */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-indigo-400/50 pb-3 font-mono text-[12px] tracking-wide text-indigo-200">
                <span>NO. HWM-0001 · 견적 예시</span>
                <span>화물잇다 요금표 기준</span>
              </div>
              <p className="text-[15px] font-semibold text-indigo-200">화물잇다 운송장 · 견적</p>
              <h2 className="mt-3 text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
                첫 운송,
                <br />
                요금부터 확인해 보세요
              </h2>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-indigo-100">가입은 이메일만 있으면 1분이면 끝나요. 요금을 보고 마음에 들 때 요청하면 돼요.</p>
              {/* 요금 줄: 영수증처럼 항목 · 점선 · 금액 */}
              <dl className="mt-9 max-w-md space-y-2.5 border-t border-dashed border-indigo-400/50 pt-5 text-[16px] text-indigo-100">
                {[
                  ['기본 요금', '50,000원'],
                  ['거리 1km당', '1,500원'],
                  ['톤수 1톤당', '20,000원'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-baseline gap-3">
                    <dt className="shrink-0">{k}</dt>
                    <span className="mb-1 flex-1 border-b-2 border-dotted border-indigo-400/50" aria-hidden="true" />
                    <dd className="shrink-0 font-bold tabular-nums text-white">{v}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-indigo-400/50 pt-3">
                  <dt className="font-semibold text-white">추가 요금</dt>
                  <dd className="font-bold text-white">없음</dd>
                </div>
              </dl>
              {/* 바코드 */}
              <div className="mt-8 flex items-end gap-4 text-white/90">
                <Barcode className="h-10 w-48" />
                <span className="pb-0.5 font-mono text-[12px] tracking-[0.2em] text-indigo-200">HWM 0001 2026</span>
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
              <p className="mt-1 text-[13px] text-indigo-200">로그인하지 않아도 요금은 볼 수 있어요.</p>
            </div>
          </ReceiptPrint>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}

/* ───────────── 공통 훅 ───────────── */

const mqReduce = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      mqReduce?.addEventListener('change', cb)
      return () => mqReduce?.removeEventListener('change', cb)
    },
    () => mqReduce?.matches ?? false,
    () => false,
  )
}

/** 운송장 출력: 위에 프린터 투입구, 판이 위에서부터 한 줄씩 끊기듯 인쇄되어 나옴 (인쇄 헤드 빛이 함께 내려감)
 * 화면에 들어올 때마다 다시 출력. 움직임 줄이기면 처음부터 다 보임. 출력 중엔 프린터 불이 깜빡 */
function ReceiptPrint({ className = '', children }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState('wait') // 'wait' | 'print' | 'done'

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
    <div ref={ref} className="relative">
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
      const res = await estimateFee({ distanceKm: km, requiredTonnage: Number(form.tonnage), requiredVehicleType: form.vehicle, cargoType: '일반 화물' })
      setFee(res.data)
    } catch (err) {
      setErrors({ server: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  const cell = (k) =>
    `relative flex min-w-0 flex-col justify-center px-5 py-3 transition-colors motion-reduce:transition-none ${
      errors[k] ? 'bg-rose-50' : 'focus-within:bg-indigo-50'
    }`
  const lab = (k) => `text-[13px] font-semibold ${errors[k] ? 'text-rose-700' : 'text-slate-600'}`
  const inp = 'mt-1 w-full min-w-0 bg-transparent text-lg font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-500'
  const ddBtn = 'mt-1 text-lg font-medium text-slate-900'

  const field = (k, label, input) => (
    <div className={cell(k)}>
      <label htmlFor={id(k)} id={id(`${k}-label`)} className={lab(k)}>
        {errors[k] ?? label}
      </label>
      {input}
    </div>
  )

  return (
    <div id="top-search" className="mt-10 sm:mt-12">
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid rounded-2xl border border-slate-300 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.08)] divide-y divide-slate-200 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,0.75fr)_minmax(0,0.85fr)_minmax(0,0.7fr)_auto] lg:divide-x lg:divide-y-0 [&>*:first-child]:rounded-t-2xl lg:[&>*:first-child]:rounded-l-2xl lg:[&>*:first-child]:rounded-tr-none"
      >
        {field('from', '출발지', <input id={id('from')} aria-invalid={!!errors.from} className={inp} placeholder="어디서 출발하나요?" value={form.from} onChange={(e) => set('from', e.target.value)} />)}
        {field('to', '도착지', <input id={id('to')} aria-invalid={!!errors.to} className={inp} placeholder="어디로 보내나요?" value={form.to} onChange={(e) => set('to', e.target.value)} />)}
        {field(
          'distanceKm',
          '거리',
          <span className="mt-1 flex items-baseline gap-1.5">
            <input id={id('distanceKm')} aria-invalid={!!errors.distanceKm} type="number" inputMode="decimal" min="1" max="2000" className={`${inp} mt-0 tabular-nums`} placeholder="35" value={form.distanceKm} onChange={(e) => set('distanceKm', e.target.value)} />
            <span className="text-base font-medium text-slate-600">km</span>
          </span>,
        )}
        <div className={cell('vehicle')}>
          <span id={id('vehicle-label')} className={lab('vehicle')}>차종</span>
          <Dropdown id={id('vehicle')} labelledBy={id('vehicle-label')} value={form.vehicle} onChange={(v) => set('vehicle', v)} options={VEHICLE_TYPES} buttonClassName={ddBtn} />
        </div>
        <div className={cell('tonnage')}>
          <span id={id('tonnage-label')} className={lab('tonnage')}>톤수</span>
          <Dropdown id={id('tonnage')} labelledBy={id('tonnage-label')} value={form.tonnage} onChange={(v) => set('tonnage', v)} options={TONNAGE_OPTIONS} buttonClassName={ddBtn} />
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

      <p className={`mt-3 flex items-center gap-2 text-[15px] ${errors.server ? 'font-medium text-rose-700' : 'text-slate-600'}`} role={errors.server ? 'alert' : undefined}>
        {errors.server ? (
          <>
            <IconAlert />
            {errors.server}
          </>
        ) : (
          '지도 연동 전이라 거리는 직접 입력해요. 로그인하지 않아도 확인할 수 있어요.'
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
        <Link to="/company/requests/new" className={`${BTN} mt-6 h-14 bg-indigo-700 px-7 text-lg text-white hover:bg-indigo-800 active:bg-indigo-900`}>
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

const STORY = [
  { video: '1-pack', short: '화물 등록', badge: SHIPMENT_STATUS.REQUESTED, t: '화물을 등록하면', d: '주소와 화물 정보만 넣으면 요금이 바로 확정되고, 기사님들에게 요청이 보여요.' },
  { video: '2-load', short: '기사 수락과 상차', badge: DISPATCH_STATUS.PICKED_UP, t: '조건이 맞는 기사님이\n수락하고 상차해요', d: '차종과 톤수가 맞는 기사님만 요청을 볼 수 있어서, 엉뚱한 차가 오지 않아요.' },
  { video: '3-drive', short: '실시간 운송', badge: SHIPMENT_STATUS.IN_TRANSIT, t: '지금 어디쯤인지\n화면에서 바로 봐요', d: '출발, 상차, 하차가 바뀔 때마다 화주 화면에 바로 반영돼요. 전화로 물어볼 필요가 없어요.' },
  { video: '4-deliver', short: '하차 완료', badge: DISPATCH_STATUS.COMPLETED, t: '받는 곳에 도착하면\n운송 끝', d: '하차 완료와 함께 운송 내역과 요금이 그대로 남아요.' },
]

const clamp = (v) => Math.min(1, Math.max(0, v))
const seg = (p, a, b) => clamp((p - a) / (b - a))
const ease = (t) => 1 - (1 - t) ** 3
const lerp = (a, b, t) => a + (b - a) * t

/** 섹션을 스크롤로 지나가는 정도 0~1 (섹션 위가 화면 위에 닿을 때 0, 섹션 끝이 화면 아래에 닿을 때 1) */
function useScrollProgress(ref) {
  const [p, setP] = useState(0)
  useEffect(() => {
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const total = r.height - window.innerHeight
        setP(total > 0 ? clamp(-r.top / total) : 0)
      })
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [ref])
  return p
}

/* 이미지 시퀀스: public/story/frames/f001~f255.webp (Pexels 영상 4개의 핵심 4~5초를 초당 15장으로 뽑은 것, 출처 story/video/CREDITS.txt)
 * 단계 경계(프레임 번호): 포장 0~59, 상차 60~119, 운송 120~179, 배송 180~254 */
const FRAME_COUNT = 255
const CHAPTER_START = [0, 60, 120, 180, FRAME_COUNT]
const HOLD = 0.15 // 단계 시작 후 이만큼은 화면을 멈추고 글을 먼저 보여줌
const frameUrl = (i) => `/story/frames/f${String(i + 1).padStart(3, '0')}.webp`

/**
 * 토스식 스크롤 재생: 섹션이 화면에 고정된 채, 스크롤한 만큼 프레임을 캔버스에 그려 영상이 재생되는 것처럼 보임.
 * 설명은 영상 위 왼쪽 아래에 겹쳐서 단계마다 나타났다 사라짐.
 * 움직임 줄이기면 단계별 정지 사진 + 설명으로 보여줌.
 */
function ScrollFilm() {
  const reduce = useReducedMotion()
  const sectionRef = useRef(null)
  const canvasRef = useRef(null)
  const imgs = useRef([])
  const drawRef = useRef(null)
  const [near, setNear] = useState(false)
  const [failed, setFailed] = useState(false)
  const p = useScrollProgress(sectionRef)

  const x = Math.min(p * FRAME_COUNT, FRAME_COUNT - 0.001) // 끝(100%)에서 1단계로 되돌아가던 버그 방지
  const chapter = Math.min(STORY.length - 1, Math.max(0, CHAPTER_START.findIndex((st, i) => x >= st && x < CHAPTER_START[i + 1])))
  const localT = (i) => clamp((x - CHAPTER_START[i]) / (CHAPTER_START[i + 1] - CHAPTER_START[i]))
  const a0 = CHAPTER_START[chapter]
  const b0 = CHAPTER_START[chapter + 1]
  const target = a0 + clamp((localT(chapter) - HOLD) / (1 - HOLD)) * (b0 - a0 - 1)
  const targetRef = useRef(0)
  useEffect(() => {
    targetRef.current = target
  }, [target])

  // 섹션이 가까워지면 프레임을 순서대로 불러옴
  useEffect(() => {
    const el = sectionRef.current
    if (!el || reduce) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '1200px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  useEffect(() => {
    if (!near) return
    for (let i = 0; i < FRAME_COUNT; i++) {
      if (imgs.current[i]) continue
      const img = new Image()
      img.decoding = 'async'
      img.src = frameUrl(i)
      if (i === 0) img.onerror = () => setFailed(true)
      img.onload = () => {
        if (i === 0) drawRef.current?.()
      }
      imgs.current[i] = img
    }
  }, [near])

  // 캔버스 그리기: 보이는 프레임이 목표 프레임을 부드럽게 따라감(관성) → 스크롤을 휙 내려도 배속처럼 튀지 않음
  useEffect(() => {
    if (!near) return
    let raf = 0
    let cur = targetRef.current
    let drawn = -1
    const draw = (force) => {
      const c = canvasRef.current
      if (!c) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(c.clientWidth * dpr)
      const h = Math.round(c.clientHeight * dpr)
      const resized = c.width !== w || c.height !== h
      if (resized) {
        c.width = w
        c.height = h
      }
      const want = Math.round(cur)
      if (want === drawn && !resized && !force) return
      let img = null
      for (let i = want; i >= 0; i--) {
        const cand = imgs.current[i]
        if (cand && cand.complete && cand.naturalWidth) {
          img = cand
          break
        }
      }
      if (!img) return
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
      const dw = img.naturalWidth * scale
      const dh = img.naturalHeight * scale
      c.getContext('2d').drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
      drawn = want
    }
    drawRef.current = () => draw(true)
    const tick = () => {
      const t = targetRef.current
      cur += (t - cur) * 0.08
      if (Math.abs(t - cur) < 0.05) cur = t
      draw(false)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const onResize = () => draw(true)
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [near])

  // 단계 안에서의 진행도 → 설명 글 투명도 (처음 15%에 나타나고 마지막 15%에 사라짐)
  const textOpacity = (i) => {
    if (i !== chapter) return 0
    const t = localT(i)
    const fadeIn = i === 0 ? 1 : clamp(t / (HOLD * 0.8))
    const fadeOut = i === STORY.length - 1 ? 1 : clamp((1 - t) / 0.1)
    return Math.min(fadeIn, fadeOut)
  }

  const head = (
    <>
      <p className="text-lg font-semibold text-indigo-300">이용 방법</p>
      <h2 className="mt-2 text-[28px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-4xl">요청부터 도착까지, 이렇게 움직여요</h2>
    </>
  )

  // 움직임 줄이기: 정지 사진 + 설명
  if (reduce || failed) {
    return (
      <section id="how" className="bg-slate-950 text-white">
        <div className={`${WRAP} py-20`}>
          {head}
          <ol className="mt-10 grid gap-10 md:grid-cols-2">
            {STORY.map((s, i) => (
              <li key={s.video}>
                {failed ? (
                  <div className="overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 to-indigo-50"><Scene p={(i + 1) / STORY.length} /></div>
                ) : (
                  <img src={frameUrl(Math.round((CHAPTER_START[i] + CHAPTER_START[i + 1]) / 2))} alt="" className="aspect-video w-full rounded-2xl object-cover" loading="lazy" />
                )}
                <p className="mt-4 text-sm font-semibold text-indigo-300">{String(i + 1).padStart(2, '0')} {s.badge.label}</p>
                <p className="mt-1 text-2xl font-bold">{s.short}</p>
                <p className="mt-2 text-[17px] leading-relaxed text-slate-300">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    )
  }

  return (
    <section id="how" ref={sectionRef} className="relative h-[600vh] bg-slate-950 text-white">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />

        {/* 글이 잘 읽히도록 왼쪽·아래 어둡게 */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-slate-950/50 md:bg-gradient-to-r md:from-slate-950/90 md:via-slate-950/45 md:to-transparent" />

        <div className={`${WRAP} relative flex h-full flex-col justify-between pb-10 pt-24 sm:pb-12`}>
          <div className="max-w-xl">{head}</div>

          {/* 단계 설명 (겹쳐두고 현재 단계만 보임) */}
          <div className="relative min-h-[15rem] max-w-xl sm:min-h-[14rem]" aria-live="polite">
            {STORY.map((s, i) => {
              const o = textOpacity(i)
              return (
                <div
                  key={s.video}
                  aria-hidden={i !== chapter}
                  className="absolute inset-x-0 bottom-0"
                  style={{ opacity: o, transform: `translateY(${(1 - o) * 16}px)` }}
                >
                  <p className="text-base font-semibold text-indigo-300 tabular-nums">
                    {String(i + 1).padStart(2, '0')} / {String(STORY.length).padStart(2, '0')} · {s.badge.label}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-[30px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">{s.t}</p>
                  <p className="mt-4 text-[17px] leading-relaxed text-slate-200 sm:text-lg">{s.d}</p>
                </div>
              )
            })}
          </div>

          {/* 단계 진행 표시 */}
          <ol className="grid grid-cols-4 gap-3" aria-label="진행 단계">
            {STORY.map((s, i) => {
              const fill = localT(i)
              return (
                <li key={s.video}>
                  <span className="block h-[3px] overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full origin-left bg-white" style={{ transform: `scaleX(${fill})` }} />
                  </span>
                  <span className={`mt-2.5 hidden text-sm font-semibold sm:block ${i === chapter ? 'text-white' : 'text-slate-400'}`}>{s.short}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
      <p className="sr-only">영상: Pexels 무료 영상. 실제 서비스 이용 장면이 아니에요.</p>
    </section>
  )
}

/**
 * 장면 (viewBox 800×420, 그림: Microsoft Fluent Emoji 3D, MIT — public/story/LICENSE-fluentui-emoji.txt)
 *  0.00~0.25 TV, 의자, 화분이 박스로 들어감
 *  0.25~0.50 트럭이 들어오고 박스가 실림
 *  0.50~0.75 트럭이 달려서 받는 곳 앞에 도착
 *  0.75~1.00 박스를 문 앞에 내려놓고 하차 완료
 */
const IMG = (n) => `/story/${n}.png`

function Scene({ p }) {
  const fall = [seg(p, 0.02, 0.12), seg(p, 0.07, 0.17), seg(p, 0.12, 0.22)].map(ease)
  const pop = seg(p, 0.2, 0.26)
  const truckIn = ease(seg(p, 0.27, 0.37))
  const load = ease(seg(p, 0.38, 0.48))
  const drive = ease(seg(p, 0.5, 0.74))
  const unload = ease(seg(p, 0.78, 0.9))
  const done = seg(p, 0.9, 0.97)

  const TRUCK_W = 250
  const truckX = lerp(-330, 50, truckIn) + lerp(0, 290, drive)
  const bobY = drive > 0 && drive < 1 ? Math.sin(p * 400) * 1.5 : 0
  // 트럭(뒤집어서 오른쪽을 봄) 짐칸 중심
  const cargoX = (tx) => tx + TRUCK_W * 0.36
  const cargoY = 268

  // 박스 위치 · 크기 · 투명도
  let px = 400
  let py = 316
  let ps = 1 + 0.14 * Math.sin(Math.PI * pop)
  let po = 1
  if (load > 0 && unload === 0) {
    px = lerp(400, cargoX(50), load)
    py = lerp(316, cargoY, load) - Math.sin(Math.PI * load) * 130
    ps = lerp(1, 0.45, load)
    po = load > 0.85 ? 1 - (load - 0.85) / 0.15 : 1
  }
  if (unload > 0) {
    px = lerp(cargoX(truckX), 655, unload)
    py = lerp(cargoY, 322, unload) - Math.sin(Math.PI * unload) * 120
    ps = lerp(0.45, 0.85, unload)
    po = Math.min(1, unload * 6)
  }
  const BOX = 112
  const items = [
    { n: 'tv', x0: 290, s: 92 },
    { n: 'chair', x0: 400, s: 84 },
    { n: 'plant', x0: 510, s: 80 },
  ]
  const checkScale = done === 0 ? 0 : 1 + 0.25 * Math.sin(Math.PI * Math.min(1, done * 1.4)) * (1 - done)

  return (
    <svg viewBox="0 0 800 420" className="block h-auto w-full" role="img" aria-label="TV, 의자, 화분이 박스에 담겨 트럭으로 받는 곳까지 운송되는 과정">
      {/* 구름 (천천히 흐름) */}
      <g transform={`translate(${-drive * 140} 0)`}>
        <image href={IMG('cloud')} x="70" y="26" width="110" height="110" opacity="0.95" />
        <image href={IMG('cloud')} x="470" y="10" width="90" height="90" opacity="0.85" />
        <image href={IMG('cloud')} x="860" y="40" width="100" height="100" opacity="0.9" />
      </g>
      {/* 나무 (트럭보다 빨리 지나감) */}
      <g transform={`translate(${-drive * 420} 0)`}>
        <image href={IMG('tree')} x="20" y="214" width="130" height="130" />
        <image href={IMG('tree')} x="520" y="230" width="110" height="110" />
        <image href={IMG('tree')} x="900" y="214" width="130" height="130" />
      </g>

      {/* 받는 곳 */}
      <image href={IMG('house')} x="590" y="150" width="210" height="210" style={{ opacity: 0.45 + 0.55 * seg(p, 0.45, 0.62) }} />

      {/* 도로 */}
      <rect x="0" y="352" width="800" height="68" className="fill-slate-300" />
      <rect x="0" y="352" width="800" height="5" className="fill-slate-400/60" />
      <g transform={`translate(${-((p * 3000) % 64)} 0)`} className="fill-white">
        {Array.from({ length: 15 }, (_, i) => (
          <rect key={i} x={i * 64} y="384" width="34" height="6" rx="3" />
        ))}
      </g>

      {/* 박스 그림자 */}
      {(load === 0 || unload === 1) && <ellipse cx={px} cy="364" rx={46 * ps} ry="7" className="fill-slate-900/15" />}

      {/* 물건들: 박스 뒤로 떨어짐 */}
      {load === 0 &&
        items.map((it, i) => {
          const t = fall[i]
          const x = lerp(it.x0, 400, t) - it.s / 2
          const y = lerp(-90, 268, t)
          const sc = lerp(1, 0.55, t)
          return (
            <g key={it.n} transform={`translate(${x + it.s / 2} ${y + it.s / 2}) scale(${sc}) rotate(${(1 - t) * (i - 1) * 18})`}>
              <image href={IMG(it.n)} x={-it.s / 2} y={-it.s / 2} width={it.s} height={it.s} />
            </g>
          )
        })}

      {/* 트럭 */}
      <ellipse cx={truckX + TRUCK_W / 2} cy="368" rx="112" ry="9" className="fill-slate-900/15" />
      <g transform={`translate(${truckX + TRUCK_W} ${150 + bobY}) scale(-1 1)`}>
        <image href={IMG('truck')} x="0" y="0" width={TRUCK_W} height={TRUCK_W} />
      </g>
      {/* 주행 바람 */}
      <g style={{ opacity: drive > 0.05 && drive < 0.95 ? 1 : 0 }} className="stroke-white" strokeWidth="5" strokeLinecap="round">
        <path d={`M${truckX - 10} 230h-46M${truckX - 22} 270h-60M${truckX - 6} 310h-38`} />
      </g>

      {/* 박스 */}
      <g transform={`translate(${px} ${py}) scale(${ps})`} style={{ opacity: po }}>
        <image href={IMG('package')} x={-BOX / 2} y={-BOX / 2} width={BOX} height={BOX} />
      </g>

      {/* 하차 완료 */}
      <g transform={`translate(655 ${232 - done * 8}) scale(${checkScale})`} style={{ opacity: done > 0 ? 1 : 0 }}>
        <image href={IMG('check')} x="-34" y="-34" width="68" height="68" />
      </g>
    </svg>
  )
}

/* ───────────── 기사 화면 예시 ───────────── */

/** 기사 화면 예시: 휴대폰 안에서 실제로 쓰는 것처럼 저절로 진행되는 데모.
 * 요청 수락 → 진행 중으로 이동 → 출발 → 상차 완료 → 하차 완료 → 다시 요청 찾기(새 요청이 올라옴) → 반복.
 * 화면에 보일 때만 움직이고, 멈춤 버튼과 움직임 줄이기를 지킨다. 금액은 요금 공식 값. */
const DEMO_JOBS = [
  // 공식: 50,000 + 35km×1,500 + 1톤×20,000 = 122,500 / 50,000 + 50km×1,500 + 2.5톤×20,000 + 윙바디 10,000 = 185,000
  // 50,000 + 12km×1,500 + 1톤×20,000 = 88,000
  { fee: 122500, from: '서울 송파구', to: '경기 성남시', v: '카고 1톤, 35km', when: '내일 09:00' },
  { fee: 185000, from: '인천 중구', to: '서울 강서구', v: '윙바디 2.5톤, 50km', when: '모레 14:00' },
  { fee: 88000, from: '서울 성동구', to: '서울 강남구', v: '카고 1톤, 12km', when: '오늘 16:00' },
]
// [이름, 머무는 시간(ms)]
const DEMO = [
  ['list', 1600],
  ['tapAccept', 650],
  ['accepted', 900],
  ['toOngoing', 1500],
  ['tapDepart', 650],
  ['departed', 1300],
  ['tapPickup', 650],
  ['pickedUp', 1300],
  ['tapComplete', 650],
  ['done', 2000],
  ['backList', 2200],
]
const DEMO_STEPS = ['수락', '출발', '상차', '하차']
const TAB_ICONS = [
  ['요청 찾기', 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3'],
  ['진행 중', 'M3 7h13v10H3zM16 10h4l1 3v4h-5'],
  ['운송 내역', 'M4 6h16M4 12h16M4 18h10'],
  ['내 정보', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'],
]

function DriverPreview() {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [inView, setInView] = useState(false)
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting)
        if (!e.isIntersecting) {
          // 화면을 벗어나면 처음 장면으로 (다시 들어오면 솟아오르기부터)
          setReady(false)
          setI(0)
        }
      },
      { threshold: 0.3 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // 등장 순서: 휴대폰이 아래에서 솟아오름(1.1초) → 화면이 켜짐 → 데모 시작. 화면을 벗어나면 처음으로
  useEffect(() => {
    if (reduce || !inView) return
    const t = setTimeout(() => setReady(true), 1700)
    return () => clearTimeout(t)
  }, [inView, reduce])
  const shown = reduce || inView

  const run = ready && !reduce
  useEffect(() => {
    if (!run) return
    const t = setTimeout(() => setI((v) => (v + 1) % DEMO.length), DEMO[i][1])
    return () => clearTimeout(t)
  }, [i, run])

  const phase = reduce ? 'list' : DEMO[i][0]
  const at = (name) => DEMO.findIndex(([n]) => n === name)
  const past = (name) => i >= at(name)
  const onOngoing = !reduce && past('toOngoing') && !past('backList')
  // 진행 단계: 0 수락, 1 출발, 2 상차, 3 하차
  const step = past('done') ? 3 : past('pickedUp') ? 2 : past('departed') ? 1 : 0
  const next = [
    ['출발하기', '상차지로 출발할 때 눌러 주세요.', 'tapDepart'],
    ['상차 완료', '짐을 다 실었으면 눌러 주세요.', 'tapPickup'],
    ['하차 완료', '하차지에 짐을 내렸으면 눌러 주세요.', 'tapComplete'],
  ][step]
  const listJobs = !reduce && past('backList') ? [DEMO_JOBS[1], DEMO_JOBS[2]] : [DEMO_JOBS[0], DEMO_JOBS[1]]
  const accepted = !reduce && past('accepted') && !past('backList')

  return (
    <figure ref={ref} className="relative mx-auto w-[300px] sm:w-[330px]">
      {/* 뒤쪽 빛: 휴대폰이 올라오면 같이 퍼짐 */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.35),transparent)] transition-[opacity,scale] duration-[1400ms] ease-out motion-reduce:transition-none ${shown ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}
        aria-hidden="true"
      />

      {/* 옆에 떠오르는 알림: 데모 장면과 맞춰서 */}
      <DemoChip show={!reduce && ready && past('backList')} className="-left-24 top-[22%]" icon="bell">
        새 요청이 도착했어요
      </DemoChip>
      <DemoChip show={!reduce && ready && past('done') && !past('backList')} className="-right-24 bottom-[30%]" icon="check">
        하차 완료 · 내역 저장
      </DemoChip>

      {/* 휴대폰 틀: 아래에서 기울어진 채 솟아올라 바로 섬 */}
      <div
        className={`relative rounded-[50px] bg-slate-950 p-3 shadow-[0_40px_80px_rgba(2,6,23,0.6),0_0_0_1px_rgba(255,255,255,0.08)] transition-[translate,rotate,scale,opacity] duration-[1100ms] ease-[cubic-bezier(0.2,0.9,0.25,1.15)] motion-reduce:transition-none ${
          shown ? 'translate-y-0 rotate-0 scale-100 opacity-100' : 'translate-y-[160px] -rotate-6 scale-90 opacity-0'
        }`}
      >
        {/* 옆 버튼 */}
        <span className="absolute -left-[3px] top-28 h-12 w-[3px] rounded-l bg-slate-800" aria-hidden="true" />
        <span className="absolute -right-[3px] top-36 h-16 w-[3px] rounded-r bg-slate-800" aria-hidden="true" />
        <div
          className="relative h-[620px] overflow-hidden rounded-[38px] bg-page text-slate-900"
          aria-hidden="true"
        >
          {/* 카메라 섬 */}
          <span className="absolute left-1/2 top-2.5 z-30 h-6 w-24 -translate-x-1/2 rounded-full bg-slate-950" />
          {/* 화면 켜짐: 검은 화면이 걷힘 */}
          <span className={`absolute inset-0 z-40 bg-slate-950 transition-opacity duration-700 motion-reduce:hidden ${shown ? 'opacity-0 delay-[900ms]' : 'opacity-100'}`} />
          {/* 알림: 수락하면 잠깐 */}
          <div
            className={`absolute inset-x-4 top-11 z-20 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-[13px] font-semibold text-white shadow-lg transition-[opacity,translate] duration-300 ${
              phase === 'toOngoing' ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
            }`}
          >
            <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500"><IconCheckTiny /></span>
            배차 완료! 진행 중 화면으로 이동해요
          </div>

          {/* 두 화면을 옆으로 넘김 */}
          <div className={`flex h-full w-[200%] transition-transform duration-500 ease-out ${onOngoing ? '-translate-x-1/2' : 'translate-x-0'}`}>
            {/* ① 요청 찾기 */}
            <div className="h-full w-1/2">
              <div className="bg-white px-5 pb-4 pt-11">
                <div className="flex items-center justify-between">
                  <p className="text-[20px] font-bold">공개 요청</p>
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-700">
                    운행 가능
                    <span className="relative h-6 w-11 rounded-full bg-indigo-600"><span className="absolute right-0.5 top-0.5 h-5 w-5 rounded-full bg-white" /></span>
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-slate-600">내 차(카고 1톤 · 윙바디 2.5톤)로 할 수 있는 요청만 보여요</p>
              </div>
              <div className="space-y-3 p-4">
                {listJobs.map((j, k) => {
                  const first = k === 0 && !past('backList')
                  const isNew = past('backList') && k === 1
                  return (
                    <div
                      key={j.from}
                      className={`rounded-2xl bg-white p-4 ring-1 transition-[box-shadow,opacity,translate] duration-500 ${isNew ? 'animate-[demo-in_600ms_ease-out_both] ring-indigo-300' : 'ring-slate-200'}`}
                    >
                      <div className="flex items-baseline justify-between">
                        <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight">{won(j.fee)}</p>
                        <span className={`text-[12px] ${isNew ? 'font-semibold text-indigo-700' : 'text-slate-500'}`}>{isNew ? '방금 올라옴' : j.when}</span>
                      </div>
                      <div className="mt-3 space-y-1 text-[14px]">
                        <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-600" />{j.from}</p>
                        <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border-2 border-indigo-600" />{j.to}</p>
                      </div>
                      <p className="mt-2 text-[13px] text-slate-600">{j.v}</p>
                      <DemoButton
                        tap={first && phase === 'tapAccept'}
                        className={first && accepted ? 'bg-emerald-600' : 'bg-indigo-700'}
                      >
                        {first && accepted ? '수락했어요' : '수락하기'}
                      </DemoButton>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* ② 진행 중 */}
            <div className="h-full w-1/2">
              <div className="bg-white px-5 pb-4 pt-11">
                <p className="text-[20px] font-bold">진행 중</p>
                <p className="mt-1 text-[13px] text-slate-600">운송 1건을 진행하고 있어요</p>
              </div>
              <div className="p-4">
                <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                  <div className="flex items-baseline justify-between">
                    <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1 ${['bg-indigo-50 text-indigo-700 ring-indigo-200', 'bg-sky-50 text-sky-700 ring-sky-200', 'bg-violet-50 text-violet-700 ring-violet-200', 'bg-emerald-50 text-emerald-700 ring-emerald-200'][step]}`}>
                      {['배차 완료', '출발', '상차 완료', '하차 완료'][step]}
                    </span>
                    <p className="text-[22px] font-bold leading-none tabular-nums">{won(DEMO_JOBS[0].fee)}</p>
                  </div>
                  {/* 단계 */}
                  <ol className="mt-4 grid grid-cols-4">
                    {DEMO_STEPS.map((s, k) => (
                      <li key={s} className="relative text-center">
                        {k > 0 && <span className={`absolute right-1/2 top-[8px] h-0.5 w-full transition-colors duration-500 ${k <= step ? 'bg-indigo-600' : 'bg-slate-200'}`} />}
                        <span className={`relative z-10 mx-auto block h-[18px] w-[18px] rounded-full transition-colors duration-500 ${k === step ? 'bg-indigo-600 ring-4 ring-indigo-100' : k < step ? 'bg-indigo-600' : 'border-2 border-slate-300 bg-white'}`} />
                        <span className={`mt-1.5 block text-[12px] font-semibold ${k <= step ? 'text-slate-900' : 'text-slate-500'}`}>{s}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-[14px]">
                    <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-600" />{DEMO_JOBS[0].from}</p>
                    <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border-2 border-indigo-600" />{DEMO_JOBS[0].to}</p>
                  </div>
                  {/* 지금 할 일 */}
                  {step < 3 ? (
                    <div className="mt-4 rounded-xl bg-indigo-50 p-3">
                      <p className="text-[13px] font-semibold text-indigo-900">지금 할 일 · {next[1]}</p>
                      <DemoButton tap={phase === next[2]} className="h-12 bg-indigo-700 text-[16px]">{next[0]}</DemoButton>
                    </div>
                  ) : (
                    <div className="mt-4 flex animate-[demo-in_500ms_ease-out_both] items-center gap-3 rounded-xl bg-emerald-50 p-3">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-white"><IconCheckSmall /></span>
                      <span>
                        <span className="block text-[15px] font-bold text-emerald-800">운송 완료</span>
                        <span className="block text-[12px] text-emerald-800">운송 내역에 저장됐어요</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 아래 탭바 */}
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-slate-200 bg-white pb-6 pt-2">
            <span className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-slate-900" />
            {TAB_ICONS.map(([t, d], k) => (
              <span key={t} className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-colors duration-300 ${k === (onOngoing ? 1 : 0) ? 'text-indigo-700' : 'text-slate-500'}`}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="sr-only">기사 앱 예시: 요청을 수락하고 출발, 상차, 하차를 버튼 하나씩 눌러 처리하는 모습. 금액은 요금 공식으로 계산한 값입니다.</figcaption>
    </figure>
  )
}

/** 휴대폰 옆에 떠오르는 알림 조각 (1280px 이상에서만) */
function DemoChip({ show, className = '', icon, children }) {
  return (
    <div
      className={`absolute z-20 hidden items-center gap-2.5 whitespace-nowrap rounded-2xl bg-white px-4 py-3 text-[14px] font-semibold text-slate-900 shadow-[0_18px_40px_rgba(2,6,23,0.35)] transition-[opacity,translate,scale] duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1.2)] xl:flex ${className} ${
        show ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-90 opacity-0'
      }`}
      aria-hidden="true"
    >
      <span className={`grid h-8 w-8 place-items-center rounded-full text-white ${icon === 'bell' ? 'bg-indigo-600' : 'bg-emerald-600'}`}>
        {icon === 'bell' ? (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" /></svg>
        ) : (
          <IconCheckSmall />
        )}
      </span>
      {children}
    </div>
  )
}

/** 데모 속 버튼: tap 이면 손가락 누르는 원이 생기고 버튼이 살짝 눌린다 */
function DemoButton({ tap, className = '', children }) {
  return (
    <span className={`relative mt-3 flex h-11 items-center justify-center overflow-hidden rounded-xl text-[15px] font-semibold text-white transition-[transform,background-color] duration-200 ${tap ? 'scale-[0.97]' : 'scale-100'} ${className}`}>
      {children}
      {tap && <span className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 animate-[demo-tap_650ms_ease-out_both] rounded-full bg-white/40" />}
    </span>
  )
}

/* ───────────── 요금 직접 계산 ───────────── */

// 백엔드 FeeCalculator.java 와 같은 공식 (바뀌면 같이 고칩니다)
function calcFee({ km, ton, vehicle, cargo }) {
  const base = FEE.base
  const distance = Math.round(km * FEE.perKm)
  const tonnage = Math.round(Number(ton) * FEE.perTon)
  const vehicleFee = vehicle === 'WING' ? 10000 : vehicle === 'REFRIGERATED' ? 30000 : 0
  const cargoFee = cargo === 'COLD' ? 20000 : cargo === 'FRAGILE' ? 15000 : 0
  const sum = base + distance + tonnage + vehicleFee + cargoFee
  return { base, distance, tonnage, vehicleFee, cargoFee, total: Math.ceil(sum / 100) * 100 }
}

const CARGO_OPTIONS = [
  { value: 'NORMAL', label: '일반' },
  { value: 'COLD', label: '냉장·냉동' },
  { value: 'FRAGILE', label: '파손 주의' },
]

function FeePlayground() {
  const [f, setF] = useState({ km: 35, ton: '1', vehicle: 'CARGO', cargo: 'NORMAL' })
  const r = calcFee(f)
  const total = useCountTo(r.total, 400)
  const uid = useId()
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const parts = [
    { k: '기본', v: r.base, c: 'stroke-indigo-700', d: 'bg-indigo-700' },
    { k: '거리', v: r.distance, c: 'stroke-indigo-400', d: 'bg-indigo-400' },
    { k: '톤수', v: r.tonnage, c: 'stroke-sky-400', d: 'bg-sky-400' },
    { k: '차종', v: r.vehicleFee, c: 'stroke-violet-400', d: 'bg-violet-400' },
    { k: '화물', v: r.cargoFee, c: 'stroke-amber-400', d: 'bg-amber-400' },
  ].filter((x) => x.v > 0)
  const sum = parts.reduce((a, x) => a + x.v, 0)

  return (
    <div className="rounded-3xl bg-page p-6 sm:p-10">
      <p className="text-lg font-bold">공식으로 계산해 보기</p>
      <p className="mt-1 text-[15px] text-slate-600">
        주소 없이 조건만 바꿔 보며 요금이 어떻게 정해지는지 보는 계산기예요. 실제 견적은 <a href="#top-search" className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>맨 위 요금 검색</a>에서 받아요.
      </p>

      <div className="mt-8">
        <div className="flex items-baseline justify-between">
          <label htmlFor={`${uid}-km`} className="text-[15px] font-semibold text-slate-700">거리</label>
          <span className="text-2xl font-bold tabular-nums">{f.km}km</span>
        </div>
        <input
          id={`${uid}-km`}
          type="range"
          min="1"
          max="300"
          value={f.km}
          onChange={(e) => set('km')(Number(e.target.value))}
          className={`mt-3 h-2 w-full cursor-pointer accent-indigo-700 ${FOCUS}`}
        />
        <div className="mt-1 flex justify-between text-[13px] text-slate-600 tabular-nums"><span>1km</span><span>300km</span></div>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Segment label="톤수" value={f.ton} onChange={set('ton')} options={TONNAGE_OPTIONS} />
        <Segment label="차종" value={f.vehicle} onChange={set('vehicle')} options={VEHICLE_TYPES} />
        <div className="sm:col-span-2">
          <Segment label="화물" value={f.cargo} onChange={set('cargo')} options={CARGO_OPTIONS} />
        </div>
      </div>

      <div className="mt-10 border-t border-slate-300 pt-6">
        {/* 왼쪽: 예상 요금 + 원형 차트 / 오른쪽: 요청 버튼 + 그 폭 안의 항목별 금액 */}
        <FeeDonut parts={parts} sum={sum} total={total}>
          <Link to="/company/requests/new" className={`${BTN} h-12 w-full bg-indigo-700 px-6 text-white hover:bg-indigo-800 active:bg-indigo-900`}>
            이 조건으로 요청하기
          </Link>
        </FeeDonut>
      </div>
    </div>
  )
}

/** 요금 구성 원형 차트: 항목에 마우스를 올리면 비율 표시 */
function FeeDonut({ parts, sum, total, children }) {
  const [hot, setHot] = useState(null)
  const R = 54
  const C = 2 * Math.PI * R
  const GAP = parts.length > 1 ? 2 : 0
  const active = parts.find((x) => x.k === hot) ?? parts.reduce((a, x) => (x.v > a.v ? x : a), parts[0])
  const segs = parts.map((x, i) => ({
    ...x,
    len: (x.v / sum) * C,
    off: parts.slice(0, i).reduce((a, y) => a + (y.v / sum) * C, 0),
  }))
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-[minmax(0,1fr)_200px]">
      <div>
        <p className="text-[15px] font-semibold text-slate-600">예상 요금</p>
        <p className="mt-1 text-[44px] font-bold leading-none tracking-tight tabular-nums">{won(total)}</p>
        <div className="mt-6 flex justify-center sm:justify-start">
          <div className="relative h-40 w-40 shrink-0">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="70" cy="70" r={R} fill="none" strokeWidth="18" className="stroke-slate-200" />
              {segs.map(({ len, off, ...x }) => {
                const dim = hot && hot !== x.k
                return (
                  <circle
                    key={x.k}
                    cx="70"
                    cy="70"
                    r={R}
                    fill="none"
                    strokeWidth={hot === x.k ? 22 : 18}
                    className={`${x.c} transition-[stroke-dasharray,stroke-dashoffset,stroke-width,opacity] duration-500 ease-out motion-reduce:transition-none`}
                    style={{ strokeDasharray: `${Math.max(len - GAP, 0.01)} ${C}`, strokeDashoffset: -off, opacity: dim ? 0.35 : 1 }}
                    onMouseEnter={() => setHot(x.k)}
                    onMouseLeave={() => setHot(null)}
                  />
                )
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[14px] font-semibold text-slate-600">{active.k}</span>
              <span className="text-2xl font-bold tabular-nums">{Math.round((active.v / sum) * 100)}%</span>
            </div>
          </div>
        </div>
      </div>

      <div>
        {children}
        {/* 범례: 버튼 폭 안에서 이름과 금액이 가까이 붙게 한 줄씩 */}
        <dl className="mt-5 space-y-1">
          {parts.map((x) => (
            <div
              key={x.k}
              onMouseEnter={() => setHot(x.k)}
              onMouseLeave={() => setHot(null)}
              className={`flex items-baseline gap-2 rounded-lg px-2 py-1.5 transition-colors motion-reduce:transition-none ${hot === x.k ? 'bg-white ring-1 ring-slate-200' : ''}`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 self-center rounded-full ${x.d}`} aria-hidden="true" />
              <dt className="text-[14px] text-slate-600">
                {x.k} <span className="tabular-nums text-[12px] text-slate-500">{Math.round((x.v / sum) * 100)}%</span>
              </dt>
              <dd className="ml-auto text-[16px] font-bold tabular-nums text-slate-900">{won(x.v)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

/* ───────────── 푸터 ─────────────
 * 실제 서비스 푸터 구성(로고·소개 / 메뉴 열 / 아래 줄 저작권·고지)을 따르되,
 * 없는 회사 정보(대표, 사업자번호, 주소, 고객센터 번호)와 없는 페이지(약관 등)는 만들지 않는다. */
const FOOTER_COLS = [
  { t: '서비스', links: [['이용 방법', '#how'], ['실시간 위치', '#track'], ['요금 안내', '#fee'], ['차량 안내', '#vehicle']] },
  { t: '화주', links: [['화주로 가입하기', '/signup?role=COMPANY'], ['운송 요청하기', '/company/requests/new'], ['로그인', '/login']] },
  { t: '기사님', links: [['기사로 가입하기', '/signup?role=DRIVER'], ['공개 요청 보기', '/driver/open'], ['로그인', '/login']] },
]

function SiteFooter() {
  const linkCls = `rounded text-[15px] text-slate-600 transition-colors hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`
  return (
    <footer className="border-t border-slate-200 bg-page">
      <div className={`${WRAP} grid gap-12 py-14 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,0.6fr))_minmax(0,1fr)] lg:gap-10 lg:py-16`}>
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-slate-600">
            화주와 화물차 기사님을 바로 잇는 운송 서비스. 요금은 공식대로, 진행 상황과 위치는 화면에서 바로.
          </p>
        </div>

        {FOOTER_COLS.map((c) => (
          <nav key={c.t} aria-label={`푸터 ${c.t} 메뉴`}>
            <p className="text-[14px] font-semibold text-slate-900">{c.t}</p>
            <ul className="mt-4 space-y-3">
              {c.links.map(([label, to]) => (
                <li key={label}>
                  {to.startsWith('#') ? (
                    <a href={to} className={linkCls}>{label}</a>
                  ) : (
                    <Link to={to} className={linkCls}>{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* 요금 기준 요약: 운송장 칸처럼 */}
        <div>
          <p className="text-[14px] font-semibold text-slate-900">요금 기준</p>
          <dl className="mt-4 border-t border-slate-300 text-[14px]">
            {[
              ['기본', '50,000원'],
              ['거리 1km당', '1,500원'],
              ['톤수 1톤당', '20,000원'],
              ['차종·화물 추가', '+10,000원부터'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-200 py-2">
                <dt className="text-slate-600">{k}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-slate-600">100원 단위 올림, 그 외 추가 요금 없음</p>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className={`${WRAP} flex flex-col gap-3 py-6 text-[13px] leading-relaxed text-slate-600 lg:flex-row lg:items-start lg:justify-between lg:gap-10`}>
          <div>
            <p className="font-semibold text-slate-700">© 2026 화물잇다</p>
            <p className="mt-1">한림대학교 KDT Java 풀스택 부트캠프 팀 프로젝트. 실제 운송 서비스를 제공하지 않는 포트폴리오용 사이트예요.</p>
          </div>
          <div className="lg:text-right">
            <p>화면 속 금액은 요금 공식으로 계산한 예시이고, 운송장 번호·기사 이름은 예시예요.</p>
            <p className="mt-1">영상: Pexels 무료 라이선스 · 일부 그림: Microsoft Fluent Emoji (MIT)</p>
          </div>
        </div>
      </div>
    </footer>
  )
}

/* ───────────── 작은 조각 ───────────── */


function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  )
}

/* ───────────── 아이콘 · 일러스트 (직접 그린 SVG) ───────────── */

const ico = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const IconCheckTiny = () => <svg {...ico} width={13} height={13} strokeWidth={3}><path d="M5 12l4 4 10-10" /></svg>
const IconCheckSmall = () => <svg {...ico} width={20} height={20}><path d="M5 12l4 4 10-10" /></svg>
const IconAlert = () => <svg {...ico} width={18} height={18}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5h.01" /></svg>

/** 차량 카드: 마우스를 올리면 차종 특징 애니메이션(TruckArt.jsx) */
function VehicleCard({ v }) {
  const [{ t, time }, hover] = useHoverTimeline(2600)
  const { Art } = v
  return (
    <div
      {...hover}
      className="group h-full overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow duration-300 hover:shadow-[0_16px_40px_rgba(15,23,42,0.10)] motion-reduce:transition-none"
    >
      <div className="relative bg-gradient-to-b from-sky-50 to-indigo-50 px-4 pb-2 pt-6">
        <Art t={t} time={time} />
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

/* 히어로 카드에서 돌아가며 보여줄 예시 (금액은 FeeCalculator 공식: 50,000 + km×1,500 + 톤×20,000 + 차종 추가) */
const HERO_QUOTES = [
  { km: 35, vehicle: '카고', ton: '1', fee: 122500 },
  { km: 50, vehicle: '윙바디', ton: '2.5', fee: 185000 }, // +10,000
  { km: 80, vehicle: '냉동탑차', ton: '5', fee: 300000 }, // +30,000
  { km: 12, vehicle: '카고', ton: '1', fee: 88000 },
]
const HERO_STATUS = [
  { label: '배차 대기', d: '기사님을 찾고 있어요', dot: 'bg-amber-500', ring: 'bg-amber-50', ping: 'bg-amber-400' },
  { label: '배차 완료', d: '기사님이 수락했어요', dot: 'bg-indigo-600', ring: 'bg-indigo-50', ping: 'bg-indigo-400' },
  { label: '상차 완료', d: '짐을 싣고 출발했어요', dot: 'bg-violet-600', ring: 'bg-violet-50', ping: 'bg-violet-400' },
  { label: '운송 중', d: '받는 곳으로 가는 중', dot: 'bg-sky-600', ring: 'bg-sky-50', ping: 'bg-sky-400' },
  { label: '하차 완료', d: '도착해서 내렸어요', dot: 'bg-emerald-600', ring: 'bg-emerald-50', done: true },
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

/** 숫자가 이전 값에서 새 값으로 부드럽게 바뀜 */
function useCountTo(value, ms = 650) {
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

/** 히어로 오른쪽: 3D 트럭 + 택배 상자(Fluent Emoji) + 떠 있는 카드들. 요금 예시와 진행 상태가 계속 바뀜 */
/** 팔레트 위에 쌓인 상자 (TruckArt와 같은 평면 그림체) */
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
  const [paused, setPaused] = useState(false)
  const reduce = useReducedMotion()
  const qi = useCycle(HERO_QUOTES.length, 3200, paused)
  const si = useCycle(HERO_STATUS.length, 2000, paused)
  const q = HERO_QUOTES[qi]
  const st = HERO_STATUS[si]
  const fee = useCountTo(q.fee)

  return (
    <div className="relative mx-auto w-full max-w-[560px]">
      <HeroArtScene q={q} qi={qi} st={st} si={si} fee={fee} paused={paused} />
      {/* 계속 움직이는 연출이라 멈춤 버튼 (움직임 줄이기 설정이면 이미 멈춰 있어서 숨김) */}
      {!reduce && <PauseToggle paused={paused} onToggle={() => setPaused((v) => !v)} className="absolute bottom-0 right-0 z-10" />}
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

      {/* 화물차(차량 안내와 같은 직접 그린 그림)가 땅에 서 있고, 뒤쪽에 상차를 기다리는 팔레트 화물. 정보 카드만 떠 있다 */}
      <div className="absolute bottom-[65px] left-1 w-[290px] sm:bottom-[78px] sm:left-2 sm:w-[380px]">
        <WingTruck t={0} />
      </div>
      <div className="absolute bottom-[68px] right-4 w-[72px] sm:bottom-[83px] sm:right-5 sm:w-[96px]">
        <PalletBoxes />
      </div>

      {/* 예상 요금: 금액은 숫자가 굴러가듯, 조건 줄은 아래에서 올라오며 바뀜 */}
      <div className="animate-float-a absolute right-0 top-0 w-[184px] rounded-2xl bg-white px-5 py-4 shadow-[0_18px_40px_rgba(15,23,42,0.16)] ring-1 ring-slate-200 [animation-delay:-1s] will-change-transform">
        <p className="text-[13px] font-semibold text-slate-600">예상 요금</p>
        <p className="text-[26px] font-bold leading-tight tabular-nums text-slate-900">{won(fee)}</p>
        <p className="mt-0.5 h-5 overflow-hidden text-[13px] text-slate-600">
          <span key={qi} className="animate-ticker block">{q.km}km, {q.vehicle} {q.ton}톤</span>
        </p>
      </div>

      {/* 조건 일치 */}
      <div className="animate-float-c absolute left-0 top-14 flex items-center gap-2 rounded-full bg-white py-2 pl-2 pr-4 shadow-[0_14px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 [animation-delay:-3.5s] will-change-transform">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-50 text-emerald-700"><IconCheckSmall /></span>
        <span className="h-5 overflow-hidden text-[14px] font-semibold text-slate-900">
          <span key={qi} className="animate-ticker block whitespace-nowrap">{q.vehicle} {q.ton}톤 기사님과 조건 일치</span>
        </span>
      </div>

      {/* 진행 상태: 배차 대기 → 배차 완료 → 상차 완료 → 운송 중 → 하차 완료 */}
      <div className="animate-float-b absolute bottom-0 left-4 flex w-[250px] items-center sm:w-[280px] gap-3 rounded-2xl bg-white py-3 pl-3 pr-4 shadow-[0_14px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 [animation-delay:-5s] will-change-transform">
        <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors duration-300 ${st.ring}`}>
          {st.done ? (
            <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white"><IconCheckTiny /></span>
          ) : (
            <>
              <span className={`absolute h-3 w-3 animate-ping rounded-full opacity-60 motion-reduce:animate-none ${st.ping}`} />
              <span className={`h-3 w-3 rounded-full ${st.dot}`} />
            </>
          )}
        </span>
        <span className="h-10 min-w-0 overflow-hidden">
          <span key={si} className="animate-ticker block">
            <span className="block text-[15px] font-bold text-slate-900">{st.label}</span>
            <span className="block truncate text-[13px] text-slate-600">{st.d}</span>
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
      const dist = el.getBoundingClientRect().top
      if (!reduce && Math.abs(dist) > vh * 1.2) {
        // 목적지 한 화면 반 앞(위로 갈 땐 뒤)까지 바로 이동
        window.scrollTo({ top: window.scrollY + dist - Math.sign(dist) * vh * 0.6, behavior: 'instant' })
      }
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      history.replaceState(null, '', `#${id}`)
      if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
}

/* ───────────── 왼쪽 섹션 내비 (토스식) ─────────────
 * 평소: 흐린 짧은 선들. 현재 섹션 선만 길고 진하게.
 * 선 하나에 마우스를 올리면: 그 선이 길어지고 옆에 작은 선 아이콘(택배 상자, 현재 섹션은 트럭) + 이름이 살짝 나타남. 누르면 이동.
 * 어두운 섹션 위에서는 흰색. 1440px 이상 화면에서만 보임. */
const SECTIONS = [
  { id: 'top', label: '처음으로' },
  { id: 'how', label: '이용 방법' },
  { id: 'track', label: '실시간 위치' },
  { id: 'fee', label: '요금 안내' },
  { id: 'vehicle', label: '차량 안내' },
  { id: 'driver', label: '기사님' },
]
const DARK_SECTIONS = ['how', 'driver']

function SideNav() {
  const [active, setActive] = useState('top')
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  const dark = DARK_SECTIONS.includes(active)

  return (
    <nav aria-label="섹션 이동" className="fixed left-6 top-1/2 z-30 hidden -translate-y-1/2 min-[1440px]:block">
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
                  className={`block h-[2px] rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none ${
                    on
                      ? `w-7 ${dark ? 'bg-white' : 'bg-slate-900'}`
                      : `w-4 group-hover/item:w-7 group-focus-visible/item:w-7 ${dark ? 'bg-white/35 group-hover/item:bg-white' : 'bg-slate-300 group-hover/item:bg-slate-900'}`
                  }`}
                />
                <span
                  className={`flex -translate-x-1 items-center gap-1.5 whitespace-nowrap text-sm font-semibold opacity-0 transition-[opacity,translate] duration-200 ease-out group-hover/item:translate-x-0 group-hover/item:opacity-100 group-focus-visible/item:translate-x-0 group-focus-visible/item:opacity-100 motion-reduce:transition-none ${
                    dark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  <span className={dark ? 'text-white/60' : 'text-slate-500'}>{on ? <NavTruck /> : <NavParcel />}</span>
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
const NavTruck = () => (
  <svg {...navIco}>
    <path d="M2 6h12v10H2zM14 9h4l3 3.5V16h-7" />
    <circle cx="6.5" cy="17.5" r="1.8" />
    <circle cx="17.5" cy="17.5" r="1.8" />
  </svg>
)
