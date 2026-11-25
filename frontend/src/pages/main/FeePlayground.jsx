import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dropdown, FOCUS, Segment } from '../../components/common/ui'
import { won } from '../../utils/format'
import { PRICED_VEHICLE_TYPES as VEHICLE_TYPES, TONNAGE_OPTIONS, BTN, FEE, calcFee, useInView, useRoll, useDesktop } from './shared'
import { useReducedMotion } from '../../utils/useReducedMotion'

// 메인 요금 안내 (#fee) 의 계산기. 요금 공식은 shared.js 의 calcFee (FeeCalculator.java 와 같은 공식). 요금표 · 규칙 전체는 FeeHelp

/*
 * 공식으로 계산해 보기 (이용 방법과 같은 짜임: 왼쪽 글 + 조작, 오른쪽 떠 있는 화면)
 * - 왼쪽: 머리말(head, MainPage) + 조건 (거리 · 톤수 · 차종 · 화물 · 왕복 · 긴급) + [요청하기]
 * - 오른쪽 떠 있는 결과 화면(창 머리줄): 요금 구성 원형 차트 | 영수증, 아래에 공식 한 줄(foot). 원 가운데 = 예상 요금(굴러가는 숫자), 원은 늘 한 바퀴 = 합계라
 *   조건이 바뀌면 조각의 비율만 바뀜. 영수증 줄 앞 색 점 = 원 조각 색. 줄 · 조각에 마우스를 올리면 서로 강조 + 가운데에 그 항목 비율 · 금액
 *   왕복 할인은 거리 조각에서 빠진 만큼으로 그리고(조각 없음), 영수증에는 − 줄로
 *   처음 화면에 들어오면 영수증을 위에서부터 한 줄씩 씀(원 · 합계도 함께 시작).
 *   그 뒤 조건이 바뀌면(사람이든 자동 예시든) 영수증 줄 금액 · 합계 · 원이 같은 순간에 바뀜 (금액은 굴러가고, 새로 생긴 줄은 왼쪽부터 써짐).
 * - 자동 예시: 이름 붙은 예시 6개를 차례로. 조건이 한 번에 바뀌고(바뀐 칸만 잠깐 빛남) 원 · 예상 요금이 같이 바뀌며, 영수증은 위에서부터 한 줄씩 다시 써짐 → 3.4초 쉼 → 다음.
 *   사람이 조건을 바꿀 때는 영수증을 다시 쓰지 않고 줄 금액만 굴러서 바뀜 (슬라이더를 끌 때 깜빡이지 않게).
 *   계산기를 누르거나(마우스 · 터치) 키보드로 만지면 그 값에서 멈춤(멈춤 단추는 따로 두지 않음). 마지막으로 만진 뒤 10초 가만히 있으면 다시 자동. 화면 밖이면 쉼. 움직임 줄이기면 자동 예시 없이 바로 값.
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
const STEP_MS = 140 // 처음 영수증 한 줄 쓰는 간격
const HOLD_MS = 3400 // 자동 예시: 다 바뀐 뒤 쉬는 시간
const IDLE_MS = 10000 // 사람이 만진 뒤 이만큼 가만히 있으면 자동 예시 다시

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

/* 원 조각 (design.md 직접 계산 판 색: 기본 indigo-700 · 거리 indigo-400 · 톤수 sky-400 · 차종 violet-400 · 화물 amber-400). k 는 영수증 줄 k 와 같음 */
const SEGS = [
  { k: 'base', name: '기본 요금', stroke: 'stroke-indigo-700', dot: 'bg-indigo-700', v: (r) => r.base },
  { k: 'distance', name: '거리', stroke: 'stroke-indigo-400', dot: 'bg-indigo-400', v: (r) => r.distance - r.roundTripDiscount },
  { k: 'tonnage', name: '톤수', stroke: 'stroke-sky-400', dot: 'bg-sky-400', v: (r) => r.tonnage },
  { k: 'vehicle', name: '차종', stroke: 'stroke-violet-400', dot: 'bg-violet-400', v: (r) => r.vehicleFee },
  { k: 'cargo', name: '화물', stroke: 'stroke-amber-400', dot: 'bg-amber-400', v: (r) => r.cargoFee },
  { k: 'urgent', name: '긴급', stroke: 'stroke-rose-400', dot: 'bg-rose-400', v: (r) => r.urgentFee },
  { k: 'round', name: '100원 올림', stroke: 'stroke-slate-400', dot: 'bg-slate-400', v: null }, // 영수증과 같은 값
]
const DOT = Object.fromEntries(SEGS.map((x) => [x.k, x.dot]))
const R = 58
const C = 2 * Math.PI * R

export default function FeePlayground({ head, foot }) {
  // 휴대폰 · 태블릿(1024px 미만)은 연출 없이 정지 화면 (움직임 줄이기와 같게)
  const desk = useDesktop()
  const reduce = useReducedMotion() || !desk
  const boxRef = useRef(null)
  const seen = useInView(boxRef, { threshold: 0.4, once: true })
  const inView = useInView(boxRef, { threshold: 0.2 })
  const [f, setF] = useState(START) // 조건 칸 (지금 고른 값) → 영수증 · 합계 · 막대가 같이 바뀜
  const [step, setStep] = useState(0) // 처음 한 번 영수증을 쓸 때 쓴 줄 수
  const [auto, setAuto] = useState(true) // 자동 예시 켜짐
  const [preset, setPreset] = useState(0)
  const [flash, setFlash] = useState(null) // 자동 예시가 방금 바꾼 칸 { k }
  const fRef = useRef(f)
  const seqTimers = useRef([]) // 칸 바꾸기 순서 (영수증을 다시 쓰기 시작해도 끊기지 않게 따로 둠)
  const seqRaf = useRef(0)
  const uid = useId()
  const [hot, setHot] = useState(null) // 마우스를 올린 항목 k (원 조각 ↔ 영수증 줄)

  const pr = calcFee(f)
  const lines = receiptLines(f, pr)
  const sub = lines.reduce((a, l) => a + l.v, 0)
  const roundUp = pr.total - sub
  const seq = lines.length + 2 // 줄들 + 올림 + 합계
  const written = reduce || step >= seq
  // 합계 · 막대: 화면에 들어온 뒤로는 지금 값 (영수증과 같은 순간에 바뀜)
  const sf = reduce || seen ? f : null
  const running = auto && !reduce && written && inView

  useEffect(() => { fRef.current = f }, [f])

  // 처음 화면에 들어올 때 한 번: 영수증을 위에서부터 한 줄씩 씀 (합계 · 막대는 그와 함께 시작)
  useEffect(() => {
    if (reduce || !seen || step >= seq) return undefined
    const t = setTimeout(() => setStep((x) => x + 1), step === 0 ? 260 : STEP_MS)
    return () => clearTimeout(t)
  }, [reduce, seen, step, seq])

  // 자동 예시: 다 쓴 뒤 3.4초 쉬었다가 → 다음 예시로 조건을 한 번에 바꿈 (바뀐 칸만 잠깐 빛남)
  //   그 순간 원 · 예상 요금이 같이 바뀌고, 영수증은 위에서부터 한 줄씩 다시 씀 (영수증 칸 높이는 고정이라 판이 출렁이지 않음)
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
      setFlash({ keys: FIELDS.filter((k) => from[k] !== target[k]) })
      seqTimers.current.push(setTimeout(() => setFlash(null), 1100))
      // 거리는 슬라이더 손잡이가 0.7초 동안 미끄러지듯 (숫자도 같이), 나머지 칸은 각자 부드럽게 옮겨 감 (Segment 미끄럼 바탕 · 글자 떠오름 · 체크 크기)
      setF({ ...target, km: from.km })
      if (from.km !== target.km) {
        const a = from.km
        const t0 = performance.now()
        const tick = (now) => {
          const p = Math.min(1, (now - t0) / 700)
          const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
          setF((x) => ({ ...x, km: p < 1 ? Math.round(a + (target.km - a) * e) : target.km }))
          if (p < 1) seqRaf.current = requestAnimationFrame(tick)
        }
        seqRaf.current = requestAnimationFrame(tick)
      }
      setPreset(next)
      setStep(0)
    }, HOLD_MS)
    return () => clearTimeout(t)
  }, [running, preset])

  // 사용자가 계산기를 만지면(마우스 · 터치 · 키보드) 자동 예시를 멈춤 → 그 값에서 이어감
  // 만지는 동안은 멈춤. 마지막으로 만진 뒤 10초 동안 아무것도 안 하면 다음 예시부터 다시 자동 (화면에 보일 때만)
  const [touched, setTouched] = useState(0)
  const stopAuto = () => {
    if (auto) { clearSeq(); setAuto(false); setFlash(null) }
    setTouched((n) => n + 1)
  }
  useEffect(() => {
    if (auto || reduce || !inView) return undefined
    const t = setTimeout(() => setAuto(true), IDLE_MS)
    return () => clearTimeout(t)
  }, [auto, touched, reduce, inView])
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const isFlash = (k) => !!flash?.keys?.includes(k)
  const fl = (k) => (isFlash(k) ? 'fee-flash rounded-lg' : '')

  // 원: 늘 한 바퀴 = 합계. 조각은 비율로만 바뀜 (처음 화면에 들어오기 전엔 0 → 들어오면 채워짐)
  const sr = sf ? calcFee(sf) : null
  const sRound = sr ? sr.total - receiptLines(sf, sr).reduce((a, l) => a + l.v, 0) : 0
  const whole = sr ? sr.total : 1
  const vals = SEGS.map((x) => (sr ? Math.max(0, x.v ? x.v(sr) : sRound) : 0))
  const segs = SEGS.map((x, i) => ({ ...x, val: vals[i], off: (vals.slice(0, i).reduce((a, v) => a + v, 0) / whole) * C, len: (vals[i] / whole) * C }))
  const shownCount = segs.filter((x) => x.len > 0.5).length
  const GAP = shownCount > 1 ? 1.6 : 0
  const totalShown = useRoll(sr ? sr.total : 0, { start: !!sr, instant: reduce, ms: 650 })
  const hotSeg = hot && segs.find((x) => x.k === hot && x.val > 0)

  // 계산기를 만지면 자동 예시를 멈춤 (머리말 · 도움말은 빼고 조건 칸 · 결과 판에서만)
  const touch = {
    onPointerDownCapture: stopAuto,
    onKeyDownCapture: (e) => { if (e.key !== 'Tab' && e.key !== 'Shift') stopAuto() },
  }

  return (
    // 이용 방법과 같은 짜임: 왼쪽 = 머리말 + 조건 칸 + 요청 단추 / 오른쪽 = 떠 있는 결과 화면(창 머리줄 · 원 + 영수증 · 공식 한 줄)
    <div ref={boxRef} className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.45fr)_minmax(0,1fr)] lg:gap-12 xl:gap-16">
      <div className="flex flex-col">
        {head}
        <div {...touch} className="mt-7 grid gap-x-4 gap-y-4 sm:grid-cols-2">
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
            <Segment size="lg" label="화물" value={f.cargo} onChange={set('cargo')} options={CARGO_OPTIONS} className={`sm:col-span-2 ${fl('cargo')}`} labelClassName="text-[15px] font-semibold text-slate-700" />
            <div className="sm:col-span-2">
              <p className="text-[15px] font-semibold text-slate-700">더하기 · 빼기</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Toggle on={f.roundTrip} flash={isFlash('roundTrip')} onClick={() => set('roundTrip')(!f.roundTrip)}>왕복</Toggle>
                <Toggle on={f.urgent} flash={isFlash('urgent')} onClick={() => set('urgent')(!f.urgent)}>긴급</Toggle>
              </div>
            </div>
        </div>
          {/* 요청 화면(restoreRequest)이 받는 칸만: 차종 · 톤수. 거리는 주소로 다시 계산, 화물 온도 · 파손 · 왕복 · 긴급은 요청 화면에서 고름 */}
          <Link to="/company/requests/new" state={{ copy: { requiredVehicleType: f.vehicle, requiredTonnage: f.ton } }} className={`${BTN} mt-7 h-12 w-full bg-indigo-700 px-6 text-[16px] text-white hover:bg-indigo-800 active:bg-indigo-900`}>
            이 차종 · 톤수로 요청하기
          </Link>
        </div>

        {/* 결과 화면: 이용 방법의 노트북 창처럼 떠 있는 판 (뒤에 옅은 남색 번짐). 원(가운데 예상 요금) | 영수증. 처음엔 영수증을 위에서부터 한 줄씩, 그 뒤로는 줄 금액 · 원 · 합계가 같이 바뀜 */}
      <div className="relative">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-16 -inset-y-20 -z-10 bg-[radial-gradient(closest-side,var(--color-indigo-50),transparent)]" />
        <div {...touch} className="@container overflow-hidden rounded-[24px] bg-white shadow-[0_40px_80px_-32px_rgba(15,23,42,0.3)] ring-1 ring-slate-900/[0.06]">
          <div className="flex h-11 items-center gap-2 border-b border-slate-200 px-4" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
            <span className="ml-3 text-[14px] font-medium text-slate-600">요금 계산</span>
          </div>
          <div className="p-5 sm:p-8">
          <div className="grid items-center gap-6 @min-[560px]:grid-cols-[208px_minmax(0,1fr)] @min-[560px]:gap-8">
            {/* 원 */}
            <div className="relative mx-auto h-52 w-52" aria-hidden="true">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle cx="70" cy="70" r={R} fill="none" strokeWidth="14" className="stroke-slate-100" />
                {segs.map((x) => {
                  const dim = hot && hot !== x.k
                  return (
                    <circle
                      key={x.k}
                      cx="70"
                      cy="70"
                      r={R}
                      fill="none"
                      strokeWidth={hot === x.k ? 18 : 14}
                      className={`${x.stroke} cursor-default transition-[stroke-dasharray,stroke-dashoffset,stroke-width,opacity] duration-700 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none`}
                      style={{ strokeDasharray: `${Math.max(x.len - GAP, 0)} ${C}`, strokeDashoffset: -x.off, opacity: dim ? 0.3 : 1 }}
                      onMouseEnter={() => setHot(x.k)}
                      onMouseLeave={() => setHot(null)}
                    />
                  )
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                {hotSeg ? (
                  <>
                    <span className="flex items-center gap-1.5 text-[14px] font-semibold text-slate-600"><span className={`h-2 w-2 rounded-full ${hotSeg.dot}`} />{hotSeg.name}</span>
                    <span className="mt-0.5 text-[30px] font-bold leading-none tabular-nums text-slate-900">{Math.round((hotSeg.val / whole) * 100)}%</span>
                    <span className="mt-1 text-[14px] font-semibold tabular-nums text-slate-600">{won(hotSeg.val)}</span>
                  </>
                ) : (
                  <>
                    <span className="text-[14px] font-semibold text-slate-600">예상 요금</span>
                    <span className="mt-1 whitespace-nowrap text-[26px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(totalShown)}</span>
                    <span className="mt-1.5 text-[14px] text-slate-600">공식으로 계산</span>
                  </>
                )}
              </div>
            </div>
            {/* 화면 낭독기: 합계는 영수증 맨 아래 줄이 읽어 줌 */}

            {/* 영수증 */}
            <div className="flex min-w-0 flex-col">
              <p className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2.5 text-[14px] text-slate-600">
                <span className="text-[15px] font-bold text-slate-900">영수증</span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-indigo-600 transition-opacity duration-200 motion-reduce:transition-none ${written ? 'opacity-0' : 'opacity-100'}`} />
                  {written ? '예시 계산' : '계산 중…'}
                </span>
              </p>
              <dl className="mt-1.5 min-h-[210px] text-[15px]">
                {/* 자동 예시가 바뀌면(preset) 줄을 새로 그려 0부터 다시 씀. 사람이 바꿀 때는 그대로 두고 금액만 굴러감 */}
                {lines.map((l, n) => (
                  <Line key={`${l.k}-${preset}`} show={reduce || step > n} instant={reduce} label={l.label} unit={l.unit} v={l.v} plus={l.plus}
                    dot={DOT[l.k]} hot={hot === l.k} dim={!!hot && hot !== l.k} onHover={(on) => setHot(on && DOT[l.k] ? l.k : null)} />
                ))}
              </dl>
              <dl className="border-t border-dashed border-slate-300 pt-1.5 text-[15px]">
                <Line key={`round-${preset}`} show={reduce || step > lines.length} instant={reduce} label={`100원 단위 올림 (항목 합 ${won(sub)})`} v={roundUp} plus accent={roundUp > 0}
                  dot={DOT.round} hot={hot === 'round'} dim={!!hot && hot !== 'round'} onHover={(on) => setHot(on && roundUp > 0 ? 'round' : null)} />
              </dl>
              <div className={`mt-2 flex items-baseline justify-between border-t-2 border-slate-900 pt-2.5 ${reduce || step > lines.length + 1 ? (reduce ? '' : 'rc-write') : 'invisible'}`} aria-live={auto ? 'off' : 'polite'}>
                <span className="text-[15px] font-bold text-slate-900">합계</span>
                <span className="text-[22px] font-bold tabular-nums text-slate-900">{won(pr.total)}</span>
              </div>
            </div>
          </div>
          </div>
          {foot && <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-8">{foot}</div>}
        </div>
      </div>
    </div>
  )
}

/** 영수증 한 줄: 나타날 때 왼쪽부터 써지며 금액이 0에서 올라감 */
function Line({ show, instant, label, unit, v, plus, strong, accent, dot, hot, dim, onHover }) {
  const shown = useRoll(v, { start: show, instant })
  const sign = v < 0 ? '−' : plus ? '+' : ''
  return (
    <div onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)}
      className={`-mx-2 flex h-[30px] items-center justify-between gap-3 rounded-md px-2 transition-[background-color,opacity] duration-200 motion-reduce:transition-none ${hot ? 'bg-slate-100' : ''} ${dim ? 'opacity-50' : ''} ${show ? (instant ? '' : 'rc-write') : 'invisible'}`}>
      <dt className={`flex min-w-0 items-center gap-2 ${strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot ?? 'bg-[repeating-linear-gradient(135deg,var(--color-slate-400)_0_2px,transparent_2px_4px)] ring-1 ring-slate-300'}`} />
        <span className="truncate">{label}</span>
        {unit && <span className="shrink-0 text-[14px] text-slate-600">{unit}</span>}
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
      className={`flex h-11 items-center justify-center gap-1.5 rounded-lg text-[15px] font-semibold ring-1 transition-colors duration-300 motion-reduce:transition-none ${FOCUS} ${flash ? 'fee-flash' : ''} ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'}`}
    >
      <span className={`grid h-4 w-4 place-items-center rounded transition-colors duration-300 motion-reduce:transition-none ${on ? 'bg-white text-slate-900' : 'ring-1 ring-slate-400'}`} aria-hidden="true">
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`transition-[opacity,scale] duration-300 ease-[cubic-bezier(.3,1.4,.5,1)] motion-reduce:transition-none ${on ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}><path d="M3.5 8.5l3 3 6-7" /></svg>
      </span>
      {children}
    </button>
  )
}
