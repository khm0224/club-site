import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, Segment } from '../../components/common/ui'
import { VEHICLE_TYPES, won } from '../../utils/format'
import { TONNAGE_OPTIONS, BTN, FEE, calcFee, useInView, useRoll } from './shared'
import { useReducedMotion } from '../../utils/useReducedMotion'

// 메인 요금 안내 (#fee) 의 계산기. 요금 공식은 shared.js 의 calcFee (FeeCalculator.java 와 같은 공식). 요금표 · 규칙 전체는 FeeHelp

/*
 * 공식으로 계산해 보기
 * - 위: 예상 요금(크게, 굴러가는 숫자) + 쌓이는 요금 막대. 막대는 늘 꽉 찬 한 줄(= 할인 전 금액)이고 기본 · 거리 · 톤수 · 차종 · 화물 · 긴급 · 올림
 *   칸이 비율로만 바뀜 → 끝이 늘었다 줄었다 하지 않음. 왕복 할인은 오른쪽 끝 빗금 칸.
 * - 아래: 조건 | 영수증. 조건이 바뀌면(사람이든 자동 예시든) 0.35초 기다렸다가 영수증을 위에서부터 한 줄씩 다시 씀(한 줄 0.14초, 글자가 왼쪽부터 써짐).
 *   다 쓰면 그 값으로 합계가 굴러가고 막대 칸이 한 번에 바뀜.
 * - 자동 예시: 이름 붙은 예시 6개를 차례로. 칸이 하나씩 바뀌며 잠깐 빛남 → 영수증 다시 씀 → 합계 · 막대 → 3초 쉼 → 다음.
 *   계산기를 누르거나(마우스 · 터치) 키보드로 만지면 그 값에서 멈춤(멈춤 단추는 따로 두지 않음). 화면 밖이면 쉼. 움직임 줄이기면 자동 예시 없이 바로 값.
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
const STEP_MS = 140 // 영수증 한 줄 쓰는 간격
const REWRITE_WAIT = 350 // 조건이 바뀐 뒤 다시 쓰기 시작할 때까지 (슬라이더를 끄는 동안은 기다림)
const PRESS_MS = 300 // 자동 예시: 칸 하나 바꾸는 간격
const HOLD_MS = 3000 // 자동 예시: 영수증 · 합계 · 막대가 다 바뀐 뒤 쉬는 시간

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

export default function FeePlayground() {
  const reduce = useReducedMotion()
  const boxRef = useRef(null)
  const seen = useInView(boxRef, { threshold: 0.4, once: true })
  const inView = useInView(boxRef, { threshold: 0.2 })
  const [f, setF] = useState(START) // 조건 칸 (지금 고른 값)
  const [pf, setPf] = useState(START) // 영수증이 쓰고 있는 값
  const [print, setPrint] = useState(0) // 다시 쓸 때마다 +1 → 줄을 새로 그림
  const [step, setStep] = useState(0) // 이번에 쓴 줄 수
  const [settled, setSettled] = useState(null) // 다 쓴 값 → 합계 · 막대가 이 값으로 바뀜 (처음엔 없음)
  const [auto, setAuto] = useState(true) // 자동 예시 켜짐
  const [preset, setPreset] = useState(0)
  const [flash, setFlash] = useState(null) // 자동 예시가 방금 바꾼 칸 { k }
  const [applying, setApplying] = useState(false) // 자동 예시가 칸을 바꾸는 중
  const fRef = useRef(f)
  const seqTimers = useRef([]) // 칸 바꾸기 순서 (영수증을 다시 쓰기 시작해도 끊기지 않게 따로 둠)
  const seqRaf = useRef(0)
  const uid = useId()

  // 영수증: 쓰고 있는 값(pf)으로. 움직임 줄이기면 지금 값 그대로
  const rf = reduce ? f : pf
  const pr = calcFee(rf)
  const lines = receiptLines(rf, pr)
  const sub = lines.reduce((a, l) => a + l.v, 0)
  const roundUp = pr.total - sub
  const seq = lines.length + 2 // 줄들 + 올림 + 합계
  const written = reduce || step >= seq
  // 합계 · 막대: 다 쓴 값
  const sf = reduce ? f : settled
  const running = auto && !reduce && settled != null && written && inView && !applying

  useEffect(() => { fRef.current = f }, [f])

  // 영수증을 위에서부터 한 줄씩 씀. 다 쓰면 그 값으로 합계 · 막대가 바뀜
  useEffect(() => {
    if (reduce || !seen || step >= seq) return undefined
    const t = setTimeout(() => {
      setStep((x) => x + 1)
      if (step + 1 >= seq) setSettled(pf)
    }, step === 0 ? 260 : STEP_MS)
    return () => clearTimeout(t)
  }, [reduce, seen, step, seq, pf])

  // 조건이 바뀌면(사람이든 자동 예시든) 멈춘 뒤 0.35초에 영수증을 처음부터 다시 씀 (슬라이더를 끄는 동안은 기다림)
  useEffect(() => {
    if (reduce || same(f, pf)) return undefined
    const t = setTimeout(() => { setPf(f); setPrint((p) => p + 1); setStep(0) }, REWRITE_WAIT)
    return () => clearTimeout(t)
  }, [f, pf, reduce])

  // 자동 예시: 다 쓴 뒤 3초 쉬었다가 → 다음 예시의 칸을 하나씩 바꿈 (거리는 슬라이더가 미끄러지듯). 바꾸는 순서는 끝까지 감
  const clearSeq = () => {
    seqTimers.current.forEach(clearTimeout)
    seqTimers.current = []
    cancelAnimationFrame(seqRaf.current)
  }
  useEffect(() => () => clearSeq(), [])
  useEffect(() => {
    if (!running) return undefined
    const t = setTimeout(() => {
      const next = (preset + 1) % PRESETS.length
      const target = PRESETS[next].f
      const from = fRef.current
      const changed = FIELDS.filter((k) => from[k] !== target[k])
      const later = (fn, ms) => seqTimers.current.push(setTimeout(fn, ms))
      setApplying(true)
      changed.forEach((k, n) => {
        later(() => {
          setFlash({ k })
          later(() => setFlash(null), 1100)
          if (k === 'km') {
            const a = from.km
            const t0 = performance.now()
            const tick = (now) => {
              const p = Math.min(1, (now - t0) / 420)
              const e = 1 - (1 - p) ** 3
              setF((x) => ({ ...x, km: p < 1 ? Math.round(a + (target.km - a) * e) : target.km }))
              if (p < 1) seqRaf.current = requestAnimationFrame(tick)
            }
            seqRaf.current = requestAnimationFrame(tick)
          } else {
            setF((x) => ({ ...x, [k]: target[k] }))
          }
        }, n * PRESS_MS)
      })
      const end = Math.max((changed.length - 1) * PRESS_MS + 20, changed[0] === 'km' ? 440 : 0)
      later(() => { setPreset(next); setApplying(false) }, end)
    }, HOLD_MS)
    return () => clearTimeout(t)
  }, [running, preset])

  // 사용자가 계산기를 만지면(마우스 · 터치 · 키보드) 자동 예시를 멈춤 → 그 값에서 이어감
  const stopAuto = () => { if (auto) { clearSeq(); setAuto(false); setApplying(false); setFlash(null) } }
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const fl = (k) => (flash?.k === k ? 'fee-flash rounded-lg' : '')

  // 막대: 늘 꽉 찬 한 줄 = 할인 전 금액. 칸은 비율로만 바뀌고(끝이 늘었다 줄었다 하지 않음), 왕복 할인은 오른쪽 끝 빗금 칸
  const sr = sf ? calcFee(sf) : null
  const sRound = sr ? sr.total - receiptLines(sf, sr).reduce((a, l) => a + l.v, 0) : 0
  const whole = sr ? sr.total + sr.roundTripDiscount : 1
  const vals = SEGS.map((s) => (sr ? Math.max(0, s.v ? s.v(sr) : sRound) : 0))
  const bars = SEGS.map((s, i) => ({ ...s, val: vals[i], x: vals.slice(0, i).reduce((a, v) => a + v, 0) / whole, w: vals[i] / whole }))
  const disc = sr ? sr.roundTripDiscount / whole : 0
  const totalShown = useRoll(sr ? sr.total : 0, { start: !!sr, instant: reduce, ms: 650 })

  return (
    <div
      ref={boxRef}
      onPointerDownCapture={stopAuto}
      onKeyDownCapture={(e) => { if (e.key !== 'Tab' && e.key !== 'Shift') stopAuto() }}
      className="rounded-3xl bg-page p-5"
    >
      {/* 위: 예상 요금 + 쌓이는 막대 */}
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-end lg:gap-8">
        <div>
          <p className="text-[15px] font-semibold text-slate-700">공식으로 계산한 예상 요금</p>
          <p className="mt-0.5 whitespace-nowrap text-[48px] font-bold leading-none tracking-tight tabular-nums text-slate-900" aria-live={auto ? 'off' : 'polite'}>{won(totalShown)}</p>
        </div>
        <div aria-hidden="true">
          <div className="relative h-12 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
            {bars.map((b) => (
              <span
                key={b.k}
                className={`absolute inset-y-0 left-0 w-full origin-left ${b.cls} transition-transform duration-700 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none`}
                style={{ transform: `translateX(${b.x * 100}%) scaleX(${b.w})` }}
              />
            ))}
            {/* 왕복 할인: 오른쪽 끝 빗금 (할인 전이었다면 여기까지) */}
            <span
              className="absolute inset-y-0 left-0 w-full origin-left bg-[repeating-linear-gradient(135deg,var(--color-slate-300)_0_4px,transparent_4px_9px)] transition-transform duration-700 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(${(1 - disc) * 100}%) scaleX(${disc})` }}
            />
            {/* 칸 사이 흰 틈: 막대 폭 판을 칸 시작점만큼 옮기고 왼쪽 2px 만 흰색 */}
            {[...bars.slice(1).map((b) => [b.k, b.x, b.w > 0]), ['disc', 1 - disc, disc > 0]].map(([k, x, on]) => (
              <span key={`g-${k}`} className="absolute inset-y-0 left-0 w-full bg-[linear-gradient(90deg,#fff_0_2px,transparent_2px)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none" style={{ transform: `translateX(${x * 100}%)`, opacity: on ? 1 : 0 }} />
            ))}
          </div>
          {/* 범례: 지금 들어간 항목만 */}
          <ul className="mt-2.5 flex min-h-5 flex-wrap gap-x-4 gap-y-1 text-[14px] text-slate-700">
            {bars.filter((b) => b.val > 0 && b.k !== 'round').map((b) => (
              <li key={b.k} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${b.cls}`} />{b.name}</li>
            ))}
            {sr?.roundTripDiscount > 0 && (
              <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-slate-400)_0_2px,transparent_2px_4px)] ring-1 ring-slate-300" />왕복 할인 −{won(sr.roundTripDiscount)}</li>
            )}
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
          <Link to="/company/requests/new" state={{ copy: { requiredVehicleType: f.vehicle, requiredTonnage: f.ton } }} className={`${BTN} mt-4 h-12 w-full bg-indigo-700 px-6 text-[16px] text-white hover:bg-indigo-800 active:bg-indigo-900`}>
            이 차종 · 톤수로 요청하기
          </Link>
        </div>

        {/* 영수증: 바뀔 때마다 위에서부터 다시 씀 */}
        <div className="flex flex-col rounded-2xl bg-white px-5 pb-4 pt-4 ring-1 ring-slate-200">
          <p className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2.5 text-[14px] text-slate-600">
            <span className="font-semibold text-slate-800">영수증</span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-indigo-600 transition-opacity duration-200 motion-reduce:transition-none ${written ? 'opacity-0' : 'opacity-100'}`} />
              {written ? '예시 계산' : '계산 중…'}
            </span>
          </p>
          <dl className="mt-1.5 text-[15px]">
            {lines.map((l, n) => (
              <Line key={`${print}-${l.k}`} show={reduce || step > n} instant={reduce} label={l.label} unit={l.unit} v={l.v} plus={l.plus} />
            ))}
          </dl>
          <dl className="mt-auto border-t border-dashed border-slate-300 pt-1.5 text-[15px]">
            <Line key={`${print}-round`} show={reduce || step > lines.length} instant={reduce} label={`100원 단위 올림 (항목 합 ${won(sub)})`} v={roundUp} plus accent={roundUp > 0} />
          </dl>
          <div key={`${print}-total`} className={`mt-2 flex items-baseline justify-between border-t-2 border-slate-900 pt-2 ${reduce || step > lines.length + 1 ? (reduce ? '' : 'rc-write') : 'invisible'}`}>
            <span className="text-[15px] font-semibold text-slate-700">합계</span>
            <span className="text-[20px] font-bold tabular-nums text-slate-900">{won(pr.total)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

const same = (a, b) => FIELDS.every((k) => a[k] === b[k])

/** 영수증 한 줄: 나타날 때 왼쪽부터 써지며 금액이 0에서 올라감 */
function Line({ show, instant, label, unit, v, plus, strong, accent }) {
  const shown = useRoll(v, { start: show, instant })
  const sign = v < 0 ? '−' : plus ? '+' : ''
  return (
    <div className={`flex h-[26px] items-baseline justify-between gap-3 ${show ? (instant ? '' : 'rc-write') : 'invisible'}`}>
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
