import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, Segment } from '../../components/common/ui'
import { VEHICLE_TYPES, won } from '../../utils/format'
import { TONNAGE_OPTIONS, BTN, FEE, calcFee, useInView, useRoll } from './shared'
import { useReducedMotion } from '../../utils/useReducedMotion'

// 메인 요금 안내 (#fee) 의 계산기. 요금 공식은 shared.js 의 calcFee (FeeCalculator.java 와 같은 공식). 요금표 · 규칙 전체는 FeeHelp

/*
 * 공식으로 계산해 보기
 * - 위: 예상 요금(크게, 굴러가는 숫자) + 쌓이는 요금 막대 (기본 · 거리 · 톤수 · 차종 · 화물 · 긴급 · 올림이 색 칸으로 쌓임. 칸 길이 = 금액,
 *   막대 전체 길이 = 합계라서 비싼 조건일수록 막대가 길어짐. 왕복 할인은 막대 끝 뒤 빗금 칸 = "할인 전이었다면 여기까지")
 * - 아래: 조건 | 영수증 (한 줄씩 찍힘. 소계 줄 대신 올림 줄에 항목 합을 같이 적음)
 * - 자동 예시: 화면에 처음 들어오면 영수증이 한 줄씩 찍히고, 이어서 이름 붙은 예시 6개를 차례로 보여 줌.
 *   예시마다 조건 칸이 하나씩 바뀌며 잠깐 빛남(누르는 것처럼) → 막대 · 영수증 · 합계가 따라 바뀜 → 3.4초 쉼 → 다음 예시.
 *   계산기를 누르거나(마우스 · 터치) 키보드로 만지는 순간 멈추고 그 값에서 이어감. "자동 예시" 알약을 눌러도 멈춤 · 다시 보기.
 *   화면 밖이면 쉼. 움직임 줄이기면 자동 예시 없이 첫 예시 그대로.
 * 거리 슬라이더는 1km 단위. 첫 예시만 주소로 계산한 도로 거리처럼 소수(35.37km)라서 100원 올림이 실제로 생김.
 */

const CARGO_OPTIONS = [
  { value: 'NORMAL', label: '일반' },
  { value: 'COLD', label: '냉장·냉동' },
  { value: 'FRAGILE', label: '파손 주의' },
]
const base = { roundTrip: false, urgent: false, cargo: 'NORMAL' }
const PRESETS = [
  { name: '냉장 화물 · 도로 거리', f: { ...base, km: 35.37, ton: '1', vehicle: 'REFRIGERATED', cargo: 'COLD' } },
  { name: '장거리 · 윙바디 5톤', f: { ...base, km: 160, ton: '5', vehicle: 'WING_BODY' } },
  { name: '가까운 곳 · 긴급', f: { ...base, km: 12, ton: '1', vehicle: 'CARGO', urgent: true } },
  { name: '왕복 · 탑차 2.5톤', f: { ...base, km: 80, ton: '2.5', vehicle: 'BOX', roundTrip: true } },
  { name: '파손 주의 · 왕복 + 긴급', f: { ...base, km: 50, ton: '2.5', vehicle: 'CARGO', cargo: 'FRAGILE', roundTrip: true, urgent: true } },
  { name: '장거리 냉동 · 긴급', f: { ...base, km: 220, ton: '5', vehicle: 'FREEZER', cargo: 'COLD', urgent: true } },
]
const START = PRESETS[0].f
const FIELDS = ['km', 'ton', 'vehicle', 'cargo', 'roundTrip', 'urgent'] // 자동 예시가 바꾸는 순서 (화면 순서)
const STEP_MS = 230 // 영수증 한 줄
const PRESS_MS = 300 // 자동 예시: 칸 하나 바꾸는 간격
const HOLD_MS = 3400 // 자동 예시: 다 바뀐 뒤 쉬는 시간

const kmText = (km) => `${Number.isInteger(km) ? km : km.toFixed(2)}km`

/** 영수증 줄 (조건에 따라 생기고 없어짐) */
function receiptLines(f, r) {
  const vehicle = VEHICLE_TYPES.find((v) => v.value === f.vehicle)?.label ?? ''
  const lines = [
    { k: 'base', label: '기본 요금', v: r.base },
    { k: 'distance', label: `거리 ${kmText(f.km)}`, unit: `× ${won(FEE.perKm)}`, v: r.distance },
    { k: 'tonnage', label: `톤수 ${f.ton}톤`, unit: `× ${won(FEE.perTon)}`, v: r.tonnage },
  ]
  if (r.vehicleFee > 0) lines.push({ k: 'vehicle', label: `차종 ${vehicle}`, v: r.vehicleFee, plus: true })
  if (r.cargoFee > 0) lines.push({ k: 'cargo', label: `화물 ${CARGO_OPTIONS.find((c) => c.value === f.cargo)?.label}`, v: r.cargoFee, plus: true })
  if (r.roundTripDiscount > 0) lines.push({ k: 'rt', label: '왕복 할인', unit: `거리 −${FEE.roundTripDiscountPercent}%`, v: -r.roundTripDiscount })
  if (r.urgentFee > 0) lines.push({ k: 'urgent', label: '긴급', unit: `할인 뒤 +${FEE.urgentPercent}%`, v: r.urgentFee, plus: true })
  return lines
}

/* 쌓이는 막대 칸 (design.md 직접 계산 판 색: 기본 indigo-700 · 거리 indigo-400 · 톤수 sky-400 · 차종 violet-400 · 화물 amber-400) */
const SEGS = [
  { k: 'base', name: '기본', cls: 'bg-indigo-700', v: (r) => r.base },
  { k: 'distance', name: '거리', cls: 'bg-indigo-400', v: (r) => r.distance - r.roundTripDiscount },
  { k: 'tonnage', name: '톤수', cls: 'bg-sky-400', v: (r) => r.tonnage },
  { k: 'vehicle', name: '차종', cls: 'bg-violet-400', v: (r) => r.vehicleFee },
  { k: 'cargo', name: '화물', cls: 'bg-amber-400', v: (r) => r.cargoFee },
  { k: 'urgent', name: '긴급', cls: 'bg-rose-400', v: (r) => r.urgentFee },
  { k: 'round', name: '올림', cls: 'bg-slate-400', v: null }, // 100원 올림 (영수증과 같은 값)
]
const SCALE = 700000 // 막대 전체 폭 = 70만 원 (더 비싸면 그 금액에 맞춤)

export default function FeePlayground() {
  const reduce = useReducedMotion()
  const boxRef = useRef(null)
  const seen = useInView(boxRef, { threshold: 0.4, once: true })
  const inView = useInView(boxRef, { threshold: 0.2 })
  const [f, setF] = useState(START)
  const [step, setStep] = useState(0) // 찍힌 줄 수 (영수증 한 번 찍기)
  const [auto, setAuto] = useState(true) // 자동 예시 켜짐
  const [preset, setPreset] = useState(0)
  const [flash, setFlash] = useState(null) // 자동 예시가 방금 바꾼 칸 { k, n }
  const fRef = useRef(f)
  const uid = useId()

  const r = calcFee(f)
  const lines = receiptLines(f, r)
  const sub = lines.reduce((a, l) => a + l.v, 0)
  const roundUp = r.total - sub
  const seq = lines.length + 1 // 줄들 + 올림
  const done = reduce || step >= seq
  const running = auto && !reduce && done && inView

  useEffect(() => { fRef.current = f }, [f])

  // 처음 한 번: 영수증 한 줄씩
  useEffect(() => {
    if (reduce || !seen || step >= seq) return undefined
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 250 : STEP_MS)
    return () => clearTimeout(t)
  }, [reduce, seen, step, seq])

  // 자동 예시: 쉬었다가 → 다음 예시의 칸을 하나씩 바꿈 (거리는 슬라이더가 미끄러지듯)
  useEffect(() => {
    if (!running) return undefined
    const timers = []
    let raf = 0
    const next = (preset + 1) % PRESETS.length
    const target = PRESETS[next].f
    timers.push(setTimeout(() => {
      const from = fRef.current
      const changed = FIELDS.filter((k) => from[k] !== target[k])
      changed.forEach((k, n) => {
        timers.push(setTimeout(() => {
          setFlash({ k })
          timers.push(setTimeout(() => setFlash(null), 1100))
          if (k === 'km') {
            const a = from.km
            const t0 = performance.now()
            const tick = (now) => {
              const p = Math.min(1, (now - t0) / 420)
              const e = 1 - (1 - p) ** 3
              setF((x) => ({ ...x, km: p < 1 ? Math.round(a + (target.km - a) * e) : target.km }))
              if (p < 1) raf = requestAnimationFrame(tick)
            }
            raf = requestAnimationFrame(tick)
          } else {
            setF((x) => ({ ...x, [k]: target[k] }))
          }
        }, n * PRESS_MS))
      })
      timers.push(setTimeout(() => setPreset(next), changed.length * PRESS_MS + 50))
    }, HOLD_MS))
    return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf) }
  }, [running, preset])

  // 사용자가 만지면 자동 예시를 멈춤 (그 값에서 이어감)
  const stopAuto = () => { if (auto) { setAuto(false); setFlash(null) } }
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const fl = (k) => (flash?.k === k ? 'fee-flash rounded-lg' : '')

  // 막대
  const scale = Math.max(SCALE, r.total + r.roundTripDiscount)
  const vals = SEGS.map((s) => Math.max(0, s.v ? s.v(r) : roundUp))
  const bars = SEGS.map((s, i) => {
    const before = vals.slice(0, i).reduce((a, v) => a + v, 0)
    return { ...s, val: vals[i], x: before / scale, w: vals[i] / scale }
  })
  const totalShown = useRoll(r.total, { start: seen || reduce, instant: reduce, ms: 650 })
  const barOn = done

  return (
    <div
      ref={boxRef}
      onPointerDownCapture={(e) => { if (!e.target.closest('[data-autochip]')) stopAuto() }}
      onKeyDownCapture={(e) => { if (e.key !== 'Tab' && e.key !== 'Shift' && !e.target.closest('[data-autochip]')) stopAuto() }}
      className="rounded-3xl bg-page p-5"
    >
      {/* 위: 예상 요금 + 쌓이는 막대 */}
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-end lg:gap-8">
        <div>
          <p className="text-[15px] font-semibold text-slate-700">공식으로 계산한 예상 요금</p>
          <p className="mt-0.5 whitespace-nowrap text-[48px] font-bold leading-none tracking-tight tabular-nums text-slate-900" aria-live={auto ? 'off' : 'polite'}>{won(totalShown)}</p>
        </div>
        <div>
          {!reduce && (
            <div className="mb-2.5 flex justify-end">
              <AutoChip auto={auto} name={PRESETS[preset].name} n={preset + 1} onToggle={() => setAuto((v) => !v)} />
            </div>
          )}
          <div aria-hidden="true" className="relative h-12 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
            {bars.map((b) => (
              <span
                key={b.k}
                className={`absolute inset-y-0 left-0 w-full origin-left ${b.cls} transition-transform duration-[600ms] ease-out motion-reduce:transition-none`}
                style={{ transform: `translateX(${(barOn ? b.x : 0) * 100}%) scaleX(${barOn ? b.w : 0})` }}
              />
            ))}
            {/* 왕복 할인: 막대 끝 뒤 빗금 (할인 전이었다면 여기까지) */}
            <span
              className="absolute inset-y-0 left-0 w-full origin-left bg-[repeating-linear-gradient(135deg,var(--color-slate-300)_0_4px,transparent_4px_9px)] transition-transform duration-[600ms] ease-out motion-reduce:transition-none"
              style={{ transform: `translateX(${(r.total / scale) * 100}%) scaleX(${barOn ? r.roundTripDiscount / scale : 0})` }}
            />
            {/* 칸 사이 흰 틈 (칸 경계가 보이게): 막대 폭 판을 칸 시작점만큼 옮기고 왼쪽 2px 만 흰색 */}
            {bars.slice(1).map((b) => (
              <span key={`g-${b.k}`} className="absolute inset-y-0 left-0 w-full bg-[linear-gradient(90deg,#fff_0_2px,transparent_2px)] transition-[transform,opacity] duration-[600ms] ease-out motion-reduce:transition-none" style={{ transform: `translateX(${(barOn ? b.x : 0) * 100}%)`, opacity: b.w > 0 && barOn ? 1 : 0 }} />
            ))}
          </div>
          {/* 범례: 지금 들어간 항목만 */}
          <ul aria-hidden="true" className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-slate-700">
            {bars.filter((b) => b.val > 0 && b.k !== 'round').map((b) => (
              <li key={b.k} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${b.cls}`} />{b.name}</li>
            ))}
            {r.roundTripDiscount > 0 && (
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-slate-400)_0_2px,transparent_2px_4px)] ring-1 ring-slate-300" />왕복 할인 −{won(r.roundTripDiscount)}</li>
            )}
            <li className="ml-auto text-slate-600">막대 끝 = {won(scale)}</li>
          </ul>
        </div>
      </div>

      {/* 아래: 조건 | 영수증 */}
      <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-7">
        <div className="flex flex-col">
          <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
            <div className={`sm:col-span-2 ${fl('km')}`}>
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
            <Segment size="lg" label="톤수" value={f.ton} onChange={set('ton')} options={TONNAGE_OPTIONS} className={fl('ton')} labelClassName="text-[15px] font-semibold text-slate-700" />
            <div className={fl('vehicle')}>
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
            <Segment size="lg" label="화물" value={f.cargo} onChange={set('cargo')} options={CARGO_OPTIONS} className={fl('cargo')} labelClassName="text-[15px] font-semibold text-slate-700" />
            <div>
              <p className="text-[15px] font-semibold text-slate-700">더하기 · 빼기</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Toggle on={f.roundTrip} flash={flash?.k === 'roundTrip'} onClick={() => set('roundTrip')(!f.roundTrip)}>왕복</Toggle>
                <Toggle on={f.urgent} flash={flash?.k === 'urgent'} onClick={() => set('urgent')(!f.urgent)}>긴급</Toggle>
              </div>
            </div>
          </div>
          {/* 요청 화면(restoreRequest)이 받는 칸만: 차종 · 톤수. 거리는 주소로 다시 계산, 화물 온도 · 파손 · 왕복 · 긴급은 요청 화면에서 고름 */}
          <Link to="/company/requests/new" state={{ copy: { requiredVehicleType: f.vehicle, requiredTonnage: f.ton } }} className={`${BTN} mt-4 h-12 w-full bg-indigo-700 px-6 text-[16px] text-white hover:bg-indigo-800 active:bg-indigo-900 `}>
            이 차종 · 톤수로 요청하기
          </Link>
        </div>

        {/* 영수증 */}
        <div className="flex flex-col rounded-2xl bg-white px-5 pb-4 pt-4 ring-1 ring-slate-200">
          <p className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2.5 text-[14px] text-slate-600">
            <span className="font-semibold text-slate-800">영수증</span>
            <span>예시 계산</span>
          </p>
          <dl className="mt-1.5 text-[15px]">
            {lines.map((l, n) => (
              <Line key={l.k} show={done || step > n} instant={reduce} label={l.label} unit={l.unit} v={l.v} plus={l.plus} />
            ))}
          </dl>
          <dl className="mt-auto border-t border-dashed border-slate-300 pt-1.5 text-[15px]">
            <Line show={done || step > lines.length} instant={reduce} label={`100원 단위 올림 (항목 합 ${won(sub)})`} v={roundUp} plus accent={roundUp > 0} />
          </dl>
          <div className="mt-2 flex items-baseline justify-between border-t-2 border-slate-900 pt-2">
            <span className="text-[15px] font-semibold text-slate-700">합계</span>
            <span className="text-[20px] font-bold tabular-nums text-slate-900">{won(r.total)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 자동 예시 알약: 지금 몇 번째 예시인지 + 눌러서 멈추기 / 다시 보기 */
function AutoChip({ auto, name, n, onToggle }) {
  return (
    <button
      type="button"
      data-autochip
      onClick={onToggle}
      aria-pressed={!auto}
      className={`inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-white px-3.5 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 transition-colors hover:bg-slate-50 motion-reduce:transition-none ${FOCUS}`}
    >
      {auto ? (
        <>
          <span className="relative grid h-2 w-2 place-items-center" aria-hidden="true"><span className="h-2 w-2 rounded-full bg-indigo-600" /></span>
          <span className="truncate">자동 예시 {n}/{PRESETS.length} · {name}</span>
          <span className="hidden shrink-0 text-slate-600 sm:inline">· 눌러서 멈추기</span>
        </>
      ) : (
        <>
          <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" /></svg>
          직접 계산 중 · 예시 다시 보기
        </>
      )}
    </button>
  )
}

/** 영수증 한 줄: 나타날 때 올라오며 금액이 0에서 올라감 */
function Line({ show, instant, label, unit, v, plus, strong, accent }) {
  const shown = useRoll(v, { start: show, instant })
  const sign = v < 0 ? '−' : plus ? '+' : ''
  return (
    <div className={`flex h-[26px] items-baseline justify-between gap-3 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${show ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0'}`}>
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

function Toggle({ on, flash, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex h-11 items-center justify-center gap-1.5 rounded-lg text-[15px] font-semibold ring-1 transition-colors motion-reduce:transition-none ${FOCUS} ${flash ? 'fee-flash' : ''} ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'}`}
    >
      <span className={`grid h-4 w-4 place-items-center rounded ${on ? 'bg-white text-slate-900' : 'ring-1 ring-slate-400'}`} aria-hidden="true">
        {on && <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>}
      </span>
      {children}
    </button>
  )
}
