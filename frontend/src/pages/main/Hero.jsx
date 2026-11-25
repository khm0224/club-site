import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, PauseToggle } from '../../components/common/ui'
import { estimateFee } from '../../api/requestApi'
import TruckPhoto from '../../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../../components/trucks/truckImages'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { errorMessage } from '../../api/axios'
import { won } from '../../utils/format'
import { STATUS_TONE, statusLabel } from '../../components/company/office'
import { PRICED_VEHICLE_TYPES as VEHICLE_TYPES, TONNAGE_OPTIONS, BTN, WRAP, EYEBROW, calcFee, useCountTo, GridLines } from './shared'
import { IconCheckTiny, IconCheckSmall, IconAlert } from './icons'

/* 메인 ① 첫 화면: 문구 · 요금 검색 · 오른쪽 그림 (MainPage 에서 나눔) */

export default function Hero() {
  return (
    <>
      {/* 첫 화면: 히어로가 화면 높이(헤더 제외)에 딱 맞게 끝남. 강점 네 가지는 바로 아래 "왜 화물잇다" 에서 */}
      {/* 바탕: 맨 위 헤더(indigo-50)에서 이어지는 옅은 남색 → 회색(page) 그라데이션, 화면 가득 (둥근 판 없음) */}
      <div id="top" className="flex min-h-[calc(100svh-4rem)] flex-col">
      {/* ① 히어로 + 요금 검색 */}
      <section className="relative isolate flex flex-1 items-center bg-gradient-to-b from-indigo-50 to-white">
        <GridLines />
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
    </>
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

/** 히어로 오른쪽: 3D 트럭 + 택배 상자 + 떠 있는 카드들. 요금 예시와 진행 상태가 계속 바뀜 */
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
