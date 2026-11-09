import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS, Segment } from '../../components/common/ui'
import { VEHICLE_TYPES, won } from '../../utils/format'
import { FEE, TONNAGE_OPTIONS, BTN, useCountTo } from './shared'
import { useReducedMotion } from '../../utils/useReducedMotion'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
// 백엔드 FeeCalculator.java 와 같은 공식 (바뀌면 같이 고칩니다)
function calcFee({ km, ton, vehicle, cargo }) {
  const base = FEE.base
  const distance = Math.round(km * FEE.perKm)
  const tonnage = Math.round(Number(ton) * FEE.perTon)
  const vehicleFee = vehicle === 'WING_BODY' ? 10000 : vehicle === 'REFRIGERATED' || vehicle === 'FREEZER' ? 30000 : 0
  const cargoFee = cargo === 'COLD' ? 20000 : cargo === 'FRAGILE' ? 15000 : 0
  const sum = base + distance + tonnage + vehicleFee + cargoFee
  return { base, distance, tonnage, vehicleFee, cargoFee, total: Math.ceil(sum / 100) * 100 }
}

const CARGO_OPTIONS = [
  { value: 'NORMAL', label: '일반' },
  { value: 'COLD', label: '냉장·냉동' },
  { value: 'FRAGILE', label: '파손 주의' },
]

/*
 * 자동 예시: 사용자가 손대기 전까지 조건을 하나씩 바꿔 가며 요금이 어떻게 변하는지 보여 줌
 * - 정해 둔 순서로 한 번에 하나만 (무엇 때문에 요금이 바뀌었는지 보이게), 2.8초마다
 * - 화면에 보일 때만 돌고, 직접 누르거나(클릭 · 터치) 키보드로 들어오면 그 자리에서 멈추고 다시 안 켬
 *   (마우스를 올리는 것만으로는 안 멈춤 — 섹션 내비로 내려오면 커서가 저절로 올라가 있어서)
 * - 바뀐 칸은 잠깐 테두리가 빛남, 거리는 슬라이더가 미끄러지듯 이동
 * - 동작 줄이기 설정이면 처음부터 안 돎
 */
const START = { km: 35, ton: '1', vehicle: 'CARGO', cargo: 'NORMAL' }
const DEMO = [{ km: 120 }, { vehicle: 'WING_BODY' }, { cargo: 'COLD' }, { ton: '5' }, { km: 230 }, { vehicle: 'REFRIGERATED' }, { cargo: 'FRAGILE' }, { ton: '2.5' }, START]
const DEMO_MS = 2800

export default function FeePlayground() {
  const [f, setF] = useState(START)
  const r = calcFee(f)
  const total = useCountTo(r.total, 400)
  const uid = useId()
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))

  // 자동 예시 상태
  const reduce = useReducedMotion()
  const boxRef = useRef(null)
  const [taken, setTaken] = useState(false) // 사용자가 손댔음 → 자동 끝
  const [inView, setInView] = useState(false)
  const [flash, setFlash] = useState(null) // 방금 바뀐 칸 (km · ton · vehicle · cargo)
  const auto = !taken && !reduce
  const take = () => { if (!taken) { setTaken(true); setFlash(null) } }

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!auto || !inView) return
    let i = 0
    let raf
    const t = setInterval(() => {
      const patch = DEMO[i % DEMO.length]
      i += 1
      const keys = Object.keys(patch)
      setFlash(keys.length === 1 ? keys[0] : 'all')
      if ('km' in patch && keys.length === 1) {
        // 거리: 슬라이더가 0.6초 동안 미끄러지듯
        const from = { v: null }
        const t0 = performance.now()
        const step = (now) => {
          const k = Math.min((now - t0) / 600, 1)
          const e = 1 - (1 - k) ** 3
          setF((x) => {
            if (from.v == null) from.v = x.km
            return { ...x, km: Math.round(from.v + (patch.km - from.v) * e) }
          })
          if (k < 1) raf = requestAnimationFrame(step)
        }
        raf = requestAnimationFrame(step)
      } else {
        setF((x) => ({ ...x, ...patch }))
      }
    }, DEMO_MS)
    return () => { clearInterval(t); cancelAnimationFrame(raf) }
  }, [auto, inView])

  const glow = (k) => (auto && (flash === k || flash === 'all') ? 'fee-flash' : '')
  const parts = [
    { k: '기본', v: r.base, c: 'stroke-indigo-700', d: 'bg-indigo-700' },
    { k: '거리', v: r.distance, c: 'stroke-indigo-400', d: 'bg-indigo-400' },
    { k: '톤수', v: r.tonnage, c: 'stroke-sky-400', d: 'bg-sky-400' },
    { k: '차종', v: r.vehicleFee, c: 'stroke-violet-400', d: 'bg-violet-400' },
    { k: '화물', v: r.cargoFee, c: 'stroke-amber-400', d: 'bg-amber-400' },
  ].filter((x) => x.v > 0)
  const sum = parts.reduce((a, x) => a + x.v, 0)

  return (
    <div
      ref={boxRef}
      onPointerDown={take}
      onFocusCapture={take}
      className="rounded-3xl bg-page p-6 sm:p-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-bold">공식으로 계산해 보기</p>
        {auto && (
          <span className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[13px] font-semibold text-slate-600" aria-live="off">
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500 opacity-60" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-indigo-500" />
            </span>
            자동 예시 중 · 직접 바꿔 보세요
          </span>
        )}
      </div>
      <p className="mt-1 text-[15px] text-slate-600">
        주소 없이 조건만 바꿔 보며 요금이 어떻게 정해지는지 보는 계산기예요. 실제 견적은 <a href="#top-search" className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>맨 위 요금 검색</a>에서 받아요.
      </p>

      <div className={`mt-8 rounded-lg ${glow('km')}`}>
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
        <div className={`rounded-lg ${glow('ton')}`}><Segment label="톤수" value={f.ton} onChange={set('ton')} options={TONNAGE_OPTIONS} /></div>
        <div className={`rounded-lg ${glow('vehicle')}`}><Segment label="차종" value={f.vehicle} onChange={set('vehicle')} options={VEHICLE_TYPES} /></div>
        <div className={`rounded-lg sm:col-span-2 ${glow('cargo')}`}>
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
