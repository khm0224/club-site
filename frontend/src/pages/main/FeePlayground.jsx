import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, Segment } from '../../components/common/ui'
import { VEHICLE_TYPES, won } from '../../utils/format'
import { TONNAGE_OPTIONS, BTN, FEE, calcFee, useInView, useRoll } from './shared'
import { useReducedMotion } from '../../utils/useReducedMotion'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔). 요금 공식은 shared.js 의 calcFee (FeeCalculator.java 와 같은 공식)

/*
 * 공식으로 계산해 보기 = 영수증
 * - 화면에 처음 들어오면 예시 조건(도로 거리 35.37km · 1톤 · 냉장탑차 · 냉장·냉동 화물)으로 영수증이 한 줄씩 찍힘:
 *   기본 → 거리 → 톤수 → 차종 → 화물 → 소계 → 100원 단위 올림 → 합계 (금액은 0에서 올라감). 한 번만.
 * - 줄이 찍힐 때 오른쪽 규칙 줄 중 그 줄에 해당하는 것이 켜짐.
 * - 조건을 바꾸면 줄 금액이 지금 값에서 새 값으로 바뀌고, 새로 생긴 줄(왕복 할인 · 긴급)은 올라오며 나타남.
 * - 동작 줄이기면 처음부터 다 찍힌 영수증.
 * 거리 슬라이더는 1km 단위. 처음 예시만 주소로 계산한 도로 거리처럼 소수(35.37km)라서 100원 올림이 실제로 생김.
 */

const CARGO_OPTIONS = [
  { value: 'NORMAL', label: '일반' },
  { value: 'COLD', label: '냉장·냉동' },
  { value: 'FRAGILE', label: '파손 주의' },
]
const START = { km: 35.37, ton: '1', vehicle: 'REFRIGERATED', cargo: 'COLD', roundTrip: false, urgent: false }
const STEP_MS = 230

/* 규칙 줄 (20자 이하) + 자세히 문장. 묶음별로 */
const RULES = [
  { group: '합계', items: [
    { id: 'round', icon: 'receipt', t: '100원 단위로 올려요', full: '항목을 모두 더한 뒤 100원 단위로 올려요.' },
    { id: 'none', icon: 'check', t: '그 밖의 추가 요금 없음', full: '요금표에 있는 것 말고는 더하지 않아요.' },
  ] },
  { group: '화물', items: [
    { id: 'cold', icon: 'snow', t: '냉장·냉동이면 파손 추가 없음', full: '냉장·냉동 화물이면 파손 주의 추가는 붙지 않아요.' },
  ] },
  { group: '왕복 · 긴급', items: [
    { id: 'rtDisc', icon: 'swap', t: '왕복은 거리 요금 −20%', full: `왕복은 거리 요금을 ${FEE.roundTripDiscountPercent}% 깎아요.` },
    { id: 'rtStop', icon: 'swap', t: '왕복 도착지엔 경유 추가 없음', full: '왕복의 실제 도착지에는 경유 추가가 붙지 않아요.' },
    { id: 'urgPct', icon: 'bolt', t: '긴급 +20%, 왕복 할인 뒤 금액', full: `긴급은 기본 · 거리 · 톤수 요금에서 왕복 할인을 뺀 금액의 ${FEE.urgentPercent}%를 더해요.` },
    { id: 'urgNot', icon: 'bolt', t: '차종·화물 추가엔 긴급 없음', full: '긴급 추가는 차종 · 화물 추가에는 붙지 않아요.' },
  ] },
  { group: '요청할 때', items: [
    { id: 'road', icon: 'pin', t: '요청 땐 주소로 도로 거리', full: '요청할 때는 주소로 도로 거리를 계산해요.' },
    { id: 'split', icon: 'trucks', t: '차가 여러 대면 화물은 운임이 적게 나오게 나눠요', full: '차가 2대 이상이고 경유지가 1곳 이하이면, 화물을 나누는 방법 중 운임 합계가 더 적게 나오는 쪽으로 나눠요.' },
  ] },
]

const kmText = (km) => `${Number.isInteger(km) ? km : km.toFixed(2)}km`

/** 영수증 줄 (조건에 따라 생기고 없어짐). rules = 이 줄이 찍힐 때 켜지는 규칙 */
function receiptLines(f, r) {
  const vehicle = VEHICLE_TYPES.find((v) => v.value === f.vehicle)?.label ?? ''
  const lines = [
    { k: 'base', label: '기본 요금', v: r.base },
    { k: 'distance', label: `거리 ${kmText(f.km)}`, unit: `× ${won(FEE.perKm)}`, v: r.distance, rules: ['road'] },
    { k: 'tonnage', label: `톤수 ${f.ton}톤`, unit: `× ${won(FEE.perTon)}`, v: r.tonnage },
  ]
  if (r.vehicleFee > 0) lines.push({ k: 'vehicle', label: `차종 ${vehicle}`, v: r.vehicleFee, plus: true })
  if (r.cargoFee > 0) lines.push({ k: 'cargo', label: `화물 ${CARGO_OPTIONS.find((c) => c.value === f.cargo)?.label}`, v: r.cargoFee, plus: true, rules: f.cargo === 'COLD' ? ['cold'] : [] })
  if (r.roundTripDiscount > 0) lines.push({ k: 'rt', label: '왕복 할인', unit: `거리 −${FEE.roundTripDiscountPercent}%`, v: -r.roundTripDiscount, rules: ['rtDisc', 'rtStop'] })
  if (r.urgentFee > 0) lines.push({ k: 'urgent', label: '긴급', unit: `+${FEE.urgentPercent}%`, v: r.urgentFee, plus: true, rules: ['urgPct', 'urgNot'] })
  return lines
}

export default function FeePlayground() {
  const reduce = useReducedMotion()
  const boxRef = useRef(null)
  const seen = useInView(boxRef, { threshold: 0.4, once: true })
  const [f, setF] = useState(START)
  const [step, setStep] = useState(0) // 찍힌 줄 수 (영수증 한 번 찍기)
  const uid = useId()
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))

  const r = calcFee(f)
  const lines = receiptLines(f, r)
  const sub = lines.reduce((a, l) => a + l.v, 0)
  const roundUp = r.total - sub
  const seq = lines.length + 3 // 줄들 + 소계 + 올림 + 합계
  const done = reduce || step >= seq

  useEffect(() => {
    if (reduce || !seen || step >= seq) return undefined
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 250 : STEP_MS)
    return () => clearTimeout(t)
  }, [reduce, seen, step, seq])

  const shown = (n) => done || step > n
  const lit = new Set()
  lines.forEach((l, n) => shown(n) && l.rules?.forEach((x) => lit.add(x)))
  if (shown(lines.length + 1)) lit.add('round')
  if (shown(lines.length + 2)) lit.add('none')

  return (
    <div ref={boxRef} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-7">
      <div className="rounded-3xl bg-page p-5 sm:p-6">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] md:gap-7">
          {/* 조건 */}
          <div className="flex flex-col gap-3">
            <p className="text-[17px] font-bold">공식으로 계산해 보기</p>
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={`${uid}-km`} className="text-[15px] font-semibold text-slate-700">거리</label>
                <span className="text-[20px] font-bold tabular-nums">{kmText(f.km)}</span>
              </div>
              <input
                id={`${uid}-km`}
                type="range"
                min="1"
                max="300"
                step="1"
                value={Math.round(f.km)}
                onChange={(e) => set('km')(Number(e.target.value))}
                aria-valuetext={kmText(f.km)}
                className={`h-11 w-full cursor-pointer accent-indigo-700 ${FOCUS}`}
              />
            </div>
            <Segment size="lg" label="톤수" value={f.ton} onChange={set('ton')} options={TONNAGE_OPTIONS} labelClassName="text-[15px] font-semibold text-slate-700" />
            <div>
              <span id={`${uid}-veh`} className="text-[15px] font-semibold text-slate-700">차종</span>
              <Dropdown
                id={`${uid}-veh-btn`}
                labelledBy={`${uid}-veh`}
                value={f.vehicle}
                onChange={set('vehicle')}
                options={VEHICLE_TYPES}
                className="mt-2"
                buttonClassName="h-11 rounded-lg bg-white px-3 text-[15px] font-semibold text-slate-900 ring-1 ring-slate-300"
              />
            </div>
            <Segment size="lg" label="화물" value={f.cargo} onChange={set('cargo')} options={CARGO_OPTIONS} labelClassName="text-[15px] font-semibold text-slate-700" />
            <div className="grid grid-cols-2 gap-2">
              <Toggle on={f.roundTrip} onClick={() => set('roundTrip')(!f.roundTrip)}>왕복</Toggle>
              <Toggle on={f.urgent} onClick={() => set('urgent')(!f.urgent)}>긴급</Toggle>
            </div>
          </div>

          {/* 영수증 */}
          <div className="flex flex-col">
            <div className="flex flex-1 flex-col rounded-2xl bg-white px-5 pb-5 pt-4 ring-1 ring-slate-200">
              <p className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2.5 text-[14px] text-slate-600">
                <span className="font-semibold text-slate-800">예상 요금</span>
                <span>예시 계산</span>
              </p>
              <dl className="mt-2 text-[15px]">
                {lines.map((l, n) => (
                  <Line key={l.k} show={shown(n)} instant={reduce} label={l.label} unit={l.unit} v={l.v} plus={l.plus} />
                ))}
              </dl>
              <dl className="mt-2 border-t border-dashed border-slate-300 pt-2 text-[15px]">
                <Line show={shown(lines.length)} instant={reduce} label="소계" v={sub} strong />
                <Line show={shown(lines.length + 1)} instant={reduce} label="100원 단위 올림" v={roundUp} plus accent={roundUp > 0} />
              </dl>
              <div className="mt-auto border-t-2 border-slate-900 pt-3">
                <Total show={shown(lines.length + 2)} instant={reduce} v={r.total} />
              </div>
            </div>
            {/* 요청 화면(restoreRequest)이 받는 칸만: 차종 · 톤수. 거리는 주소로 다시 계산, 화물 온도 · 파손 · 왕복 · 긴급은 요청 화면에서 고름 */}
            <Link to="/company/requests/new" state={{ copy: { requiredVehicleType: f.vehicle, requiredTonnage: f.ton } }} className={`${BTN} mt-3 h-12 w-full bg-indigo-700 px-6 text-[16px] text-white hover:bg-indigo-800 active:bg-indigo-900`}>
              이 차종 · 톤수로 요청하기
            </Link>
          </div>
        </div>
      </div>

      <Rules lit={lit} />
    </div>
  )
}

/** 영수증 한 줄: 나타날 때 올라오며 금액이 0에서 올라감 */
function Line({ show, instant, label, unit, v, plus, strong, accent }) {
  const shown = useRoll(v, { start: show, instant })
  const sign = v < 0 ? '−' : plus ? '+' : ''
  return (
    <div className={`flex h-7 items-baseline justify-between gap-3 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${show ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0'}`}>
      <dt className={`min-w-0 truncate ${strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
        {label}
        {unit && <span className="ml-1.5 text-[14px] text-slate-600">{unit}</span>}
      </dt>
      <dd className={`shrink-0 tabular-nums ${accent ? 'font-bold text-indigo-700' : strong ? 'font-bold text-slate-900' : 'font-semibold text-slate-900'}`}>
        {sign}{won(Math.abs(shown))}
      </dd>
    </div>
  )
}

function Total({ show, instant, v }) {
  const shown = useRoll(v, { start: show, instant, ms: 650 })
  return (
    <div className={`flex items-baseline justify-between gap-3 transition-opacity duration-300 ease-out motion-reduce:transition-none ${show ? 'opacity-100' : 'opacity-0'}`}>
      <span className="text-[15px] font-semibold text-slate-700">합계</span>
      <span className="whitespace-nowrap text-[34px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(shown)}</span>
    </div>
  )
}

function Toggle({ on, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex h-11 items-center justify-center gap-1.5 rounded-lg text-[15px] font-semibold ring-1 transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'}`}
    >
      <span className={`grid h-4 w-4 place-items-center rounded ${on ? 'bg-white text-slate-900' : 'ring-1 ring-slate-400'}`} aria-hidden="true">
        {on && <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>}
      </span>
      {children}
    </button>
  )
}

/* 규칙 아이콘 (선 하나 굵기 통일) */
const RULE_ICON = {
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  check: 'M5 12.5l4.5 4.5L19 7',
  snow: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  swap: 'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  trucks: 'M2 7h10v8H2zM12 10h4l3 3v2h-7M5 18a1.6 1.6 0 110-3.2M15.5 18a1.6 1.6 0 110-3.2',
}

/** 규칙 줄 묶음 + 자세히 (문장 전체). 지금 영수증에 쓰인 규칙은 켜짐 */
function Rules({ lit }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() } }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={wrapRef} className="relative flex flex-col">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[17px] font-bold">이것도 정해져 있어요</p>
        <button
          ref={btnRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className={`-mr-2 inline-flex h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 motion-reduce:transition-none ${FOCUS}`}
        >
          자세히
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}><path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      {/* 떠 있는 판: 아래 내용을 밀지 않음 (한 화면 맞춤 유지). 문장 전체 */}
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-12 z-30 w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-5 text-[15px] leading-relaxed text-slate-700 shadow-[0_16px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-200"
      >
        {RULES.map((g) => (
          <div key={g.group} className="mt-3 first:mt-0">
            <p className="text-[14px] font-semibold text-slate-600">{g.group}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 marker:text-slate-400">
              {g.items.map((x) => <li key={x.id}>{x.full}</li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-1 grid gap-x-6 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-1">
        {RULES.map((g) => (
          <div key={g.group}>
            <p className="text-[14px] font-semibold text-slate-600">{g.group}</p>
            <ul className="mt-0.5 space-y-0.5">
              {g.items.map((x) => {
                const on = lit.has(x.id)
                return (
                  <li key={x.id} className={`flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 text-[15px] leading-snug ring-1 transition-colors duration-300 motion-reduce:transition-none ${on ? 'bg-indigo-50 font-semibold text-indigo-900 ring-indigo-200' : 'text-slate-700 ring-transparent'}`}>
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-colors duration-300 motion-reduce:transition-none ${on ? 'text-indigo-700' : 'text-slate-400'}`} aria-hidden="true"><path d={RULE_ICON[x.icon]} /></svg>
                    <span className="min-w-0">{x.t}</span>
                    {on && <span className="sr-only">, 지금 계산에 쓰임</span>}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>

    </div>
  )
}
