import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { Link } from 'react-router-dom'
import { FOCUS, PauseToggle } from '../common/ui'
import { SHIPMENT_STATUS, won } from '../../utils/format'

/*
 * 메인 "실시간 위치" 섹션: 로그인 후 화주 대시보드를 미리 보여 주는 예시 화면.
 * 강조점은 오른쪽 지도 — 기사님 위치가 5~10분 간격으로 갱신되는 모습을 몇 초 단위로 줄여서 보여 준다.
 * 표의 "운송 중" 줄을 누르면 그 운송 건의 지도로 바뀐다.
 * 숫자·운송장 번호는 전부 예시 (화면에 "예시 화면"이라고 표시).
 */

const W = 600
const H = 380

// 지도 좌표(600×380)는 실제 지리와 무관한 그림용 좌표. 경로는 반드시 ROADS 위 꼭짓점만 이어서 만든다.
const ROADS = [
  [[0, 96], [600, 96]],
  [[0, 236], [600, 236]],
  [[0, 320], [600, 320]],
  [[210, 0], [210, 380]],
  [[440, 0], [440, 380]],
  [[210, 96], [440, 236]],
]
const ROWS = [
  {
    id: 'A', no: 'HW-2411', from: '성수', to: '판교', driver: '기사 A', car: '카고 1톤', status: 'IN_TRANSIT',
    route: [[96, 96], [210, 96], [440, 236], [522, 236]],
  },
  { id: 'B', no: 'HW-2412', from: '이천', to: '용인', driver: null, status: 'REQUESTED' },
  { id: 'C', no: 'HW-2408', from: '상암', to: '시청', driver: '기사 B', status: 'COMPLETED' },
  {
    id: 'D', no: 'HW-2413', from: '수원', to: '평택항', driver: '기사 C', car: '윙바디 2.5톤', status: 'IN_TRANSIT',
    route: [[110, 320], [210, 320], [210, 236], [440, 236], [440, 96], [530, 96]],
  },
]

const KPIS = [
  { k: '진행 중', v: '2건' },
  { k: '배차 대기', v: '1건' },
  { k: '이번 달 완료', v: '18건' },
  { k: '이번 달 운임', v: won(2340000) },
]

const MENU = ['대시보드', '운송 요청', '배차 현황', '기사 검색', '정산 내역']

const STEP_MS = 3200 // 실제 5~10분 간격을 몇 초로 줄여서 보여 줌
const START_P = 0.12

/* 경로 위 비율 p(0~1)의 좌표 */
function pointAt(pts, p) {
  const seg = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push(l)
    total += l
  }
  let d = Math.min(Math.max(p, 0), 1) * total
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const r = seg[i] ? Math.min(d / seg[i], 1) : 0
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      return { x: x0 + (x1 - x0) * r, y: y0 + (y1 - y0) * r, i }
    }
    d -= seg[i]
  }
  return { x: pts[0][0], y: pts[0][1], i: 0 }
}

/* p까지 지나온 경로 */
function traveled(pts, p) {
  const end = pointAt(pts, p)
  return [...pts.slice(0, end.i + 1), [end.x, end.y]].map(([x, y]) => `${x},${y}`).join(' ')
}

const fmtClock = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`


function useInView(ref) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return on
}

/* 위치 갱신 시뮬레이션: 목표 비율은 계단식으로, 보이는 비율은 부드럽게 따라감.
 * 도착(1)하면 잠시 뒤 "배송 완료" 팝업 → 몇 초 뒤 출발점으로 초기화 */
const CLOCK0 = 14 * 60 + 20
const fresh = (id, clock = CLOCK0) => ({ id, target: START_P, hist: [], clock, n: 0, done: false })

function useLiveTrack(id, run, reduce) {
  const [s, setS] = useState(() => fresh(id))
  const [shown, setShown] = useState(START_P)
  const shownRef = useRef(START_P)
  const lastStepRef = useRef(null) // 마지막으로 위치를 갱신한 시각 (null = 아직 안 움직임)

  // 다른 운송 건을 고르면 처음부터
  if (s.id !== id) {
    setS(fresh(id))
    setShown(START_P)
  }

  useEffect(() => {
    shownRef.current = START_P
    lastStepRef.current = null
  }, [id])

  // 5~10분 간격 갱신 (몇 초로 줄임)
  // 처음 보이자마자(다른 건을 골라도) 첫 칸을 바로 움직이고, 멈췄다 다시 켜면 남은 시간만 기다림
  useEffect(() => {
    if (!run || reduce) return
    const step = () => {
      lastStepRef.current = performance.now()
      setS((x) => {
        if (x.target >= 1) return x
        const d = 0.1 + ((x.n * 37) % 5) * 0.012
        const next = x.target + d > 0.94 ? 1 : x.target + d
        return { ...x, target: next, hist: [...x.hist, x.target].slice(-6), clock: x.clock + (x.n % 2 ? 10 : 5), n: x.n + 1 }
      })
    }
    let t
    const first = setTimeout(() => {
      step()
      t = setInterval(step, STEP_MS)
    }, lastStepRef.current == null ? 150 : Math.max(150, STEP_MS - (performance.now() - lastStepRef.current)))
    return () => { clearTimeout(first); clearInterval(t) }
  }, [run, reduce, id])

  // 도착 → 완료 팝업 → 초기화
  useEffect(() => {
    if (!run || reduce || s.target < 1) return
    const t = s.done
      ? setTimeout(() => setS((x) => fresh(x.id, x.clock + 15)), 2800)
      : setTimeout(() => setS((x) => ({ ...x, done: true })), 1500)
    return () => clearTimeout(t)
  }, [run, reduce, s.target, s.done])

  useEffect(() => {
    const from = shownRef.current
    const to = s.target
    if (reduce || to < from) {
      shownRef.current = to
      setShown(to)
      return
    }
    let raf
    const t0 = performance.now()
    const tick = (now) => {
      const k = Math.min((now - t0) / 1400, 1)
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      const v = from + (to - from) * e
      shownRef.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [s.target, reduce])

  // moving: 보이는 위치가 목표를 따라가는 중(=차가 달리는 중)
  return { ...s, shown: reduce ? 0.55 : shown, moving: !reduce && s.target - shown > 0.002 }
}

export default function TrackPreview() {
  const [sel, setSel] = useState('A')
  const [paused, setPaused] = useState(false)
  const boxRef = useRef(null)
  const inView = useInView(boxRef)
  const reduce = useReducedMotion()
  const row = ROWS.find((r) => r.id === sel)
  const live = useLiveTrack(sel, inView && !paused, reduce)

  return (
    <section id="track" className="bg-page">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <div>
            <h2 className="text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
              짐을 맡긴 뒤에도
              <br />
              차가 어디쯤인지 보여요
            </h2>
          </div>
          <p className="text-lg leading-relaxed text-slate-600 sm:text-xl">
            기사님 위치가 <strong className="font-semibold text-slate-900">5~10분마다</strong> 지도에 갱신돼요.
            맡긴 운송이 여러 건이어도 한 화면에서 같이 보여서, “지금 어디쯤이세요?” 전화가 필요 없어요.
          </p>
        </div>

        {/* 예시 화면 창 */}
        <div ref={boxRef} className="mt-12 overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(15,23,42,0.08)] ring-1 ring-slate-200 lg:mt-16">
          <div className="flex h-11 items-center gap-2 border-b border-slate-200 px-4">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="ml-3 text-[13px] font-medium text-slate-600">대시보드 · 예시 화면</span>
            <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">로그인 후 화면</span>
          </div>

          <div className="flex">
            {/* 왼쪽 메뉴 (그림) */}
            <aside className="hidden w-48 shrink-0 border-r border-slate-200 p-3 lg:block" aria-hidden="true">
              {MENU.map((m, i) => (
                <div key={m} className={`rounded-lg px-3 py-2.5 text-[14px] ${i === 0 ? 'bg-indigo-50 font-semibold text-indigo-800' : 'text-slate-600'}`}>
                  {m}
                </div>
              ))}
            </aside>

            <div className="min-w-0 flex-1 p-4 sm:p-6">
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {KPIS.map((x) => (
                  <div key={x.k} className="rounded-xl bg-page px-4 py-3.5">
                    <dt className="text-[13px] text-slate-600">{x.k}</dt>
                    <dd className="mt-1 text-xl font-bold tabular-nums">{x.v}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
                {/* 운송 목록 */}
                <div>
                  <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_4.75rem] gap-2 border-b sm:grid-cols-[4.5rem_minmax(0,1fr)_3.5rem_4.75rem] border-slate-200 px-3 pb-2 text-[13px] text-slate-600">
                    <span className="hidden sm:block">운송장</span>
                    <span>구간</span>
                    <span>기사</span>
                    <span>상태</span>
                  </div>
                  <ul>
                    {ROWS.map((r) => {
                      const st = SHIPMENT_STATUS[r.id === sel && live.done ? 'COMPLETED' : r.status]
                      const can = !!r.route
                      const on = r.id === sel
                      const inner = (
                        <>
                          <span className="hidden text-slate-600 tabular-nums sm:block">{r.no.slice(3)}</span>
                          <span className="truncate font-semibold text-slate-900">
                            {r.from} → {r.to}
                          </span>
                          <span className="text-slate-700">{r.driver ?? '—'}</span>
                          <span>
                            <span className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-[12px] font-semibold text-slate-700"><span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />{st.label}</span>
                          </span>
                        </>
                      )
                      const cls = 'grid w-full grid-cols-[minmax(0,1fr)_3.5rem_4.75rem] sm:grid-cols-[4.5rem_minmax(0,1fr)_3.5rem_4.75rem] items-center gap-2 border-b border-slate-100 px-3 py-3.5 text-left text-[14px]'
                      return (
                        <li key={r.id}>
                          {can ? (
                            <button
                              type="button"
                              onClick={() => setSel(r.id)}
                              aria-pressed={on}
                              className={`${cls} relative rounded-lg transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-indigo-50/70' : 'hover:bg-slate-50'}`}
                            >
                              {on && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-indigo-700" aria-hidden="true" />}
                              {inner}
                            </button>
                          ) : (
                            <div className={cls}>{inner}</div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  <p className="mt-3 px-3 text-[13px] text-slate-600">‘운송 중’ 줄을 누르면 그 차의 위치를 보여 줘요.</p>
                </div>

                {/* 지도 */}
                <LiveMap row={row} live={live} reduce={reduce} paused={paused} onTogglePause={() => setPaused((v) => !v)} />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-slate-600">예시 화면이에요. 회원가입 후 로그인하면 내 운송 건을 이렇게 볼 수 있어요.</p>
          <Link to="/signup" className={`inline-flex h-11 items-center rounded-xl bg-slate-900 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none ${FOCUS}`}>
            화주로 시작하기
          </Link>
        </div>
      </div>
    </section>
  )
}

function LiveMap({ row, live, reduce, paused, onTogglePause }) {
  const pts = row.route
  const cur = pointAt(pts, live.shown)
  // 차가 보는 방향: 지금 달리는 구간이 왼쪽으로 가면 그림을 뒤집음
  const seg0 = pts[cur.i] ?? pts[0]
  const seg1 = pts[cur.i + 1] ?? seg0
  const faceLeft = seg1[0] < seg0[0]
  const [ox, oy] = pts[0]
  const [dx, dy] = pts[pts.length - 1]
  const pct = (x, y) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` })

  return (
    <div className={`relative aspect-[600/380] overflow-hidden rounded-xl bg-[#EEF2F7] ring-1 ring-slate-200 ${paused ? '[&_*]:[animation-play-state:paused]' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        {/* 작은 길 */}
        {Array.from({ length: 16 }, (_, i) => (
          <line key={`v${i}`} x1={i * 40 + 12} y1="0" x2={i * 40 + 12} y2={H} stroke="#E2E7EF" strokeWidth="1.2" />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={i * 40 + 18} x2={W} y2={i * 40 + 18} stroke="#E2E7EF" strokeWidth="1.2" />
        ))}
        {/* 공원 */}
        <rect x="462" y="112" width="116" height="40" rx="12" fill="#E1ECDD" />
        <rect x="24" y="252" width="166" height="50" rx="12" fill="#E1ECDD" />
        <rect x="236" y="336" width="180" height="34" rx="12" fill="#E1ECDD" />
        <rect x="236" y="20" width="180" height="58" rx="12" fill="#E1ECDD" />
        {/* 강 */}
        <path d="M-10 150 C 90 132, 160 196, 270 170 S 440 140, 610 190" fill="none" stroke="#D3E3F3" strokeWidth="26" strokeLinecap="round" />
        {/* 큰 길 (경로는 이 길 위로만 다님) */}
        {ROADS.map((r) => (
          <g key={r.join()}>
            <polyline points={r.map((p) => p.join(',')).join(' ')} fill="none" stroke="#DCE2EA" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points={r.map((p) => p.join(',')).join(' ')} fill="none" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
        {/* 전체 경로(남은 길) */}
        <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#A5ACD9" strokeWidth="3.5" strokeDasharray="1 8" strokeLinecap="round" strokeLinejoin="round" />
        {/* 지나온 길 */}
        <polyline points={traveled(pts, live.shown)} fill="none" stroke="var(--color-indigo-700)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* 지난 위치 기록 */}
        {live.hist.map((p, i) => {
          const q = pointAt(pts, p)
          return <circle key={`${p}-${i}`} cx={q.x} cy={q.y} r="4" fill="#FFFFFF" stroke="var(--color-indigo-700)" strokeWidth="2.5" opacity={0.35 + (i / live.hist.length) * 0.5} />
        })}
        {/* 출발 */}
        <circle cx={ox} cy={oy} r="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
        {/* 도착 */}
        <path d={`M${dx} ${dy} c -9 -12 -14 -18 -14 -25 a 14 14 0 1 1 28 0 c 0 7 -5 13 -14 25 z`} fill="#0F172A" />
        <circle cx={dx} cy={dy - 25} r="5" fill="#FFFFFF" />
      </svg>

      {/* 지명 */}
      <MapLabel style={pct(ox, oy)} className="-translate-x-1/2 translate-y-3">{row.from}</MapLabel>
      <MapLabel style={pct(dx, dy)} className="-translate-x-1/2 translate-y-1.5">{row.to}</MapLabel>

      {/* 현재 위치: 택배차. 달릴 때 = 통통 튀며 바퀴 돌고 뒤로 속도선 · 먼지 / 서 있을 때 = 살짝 떨리며 배기 연기 · 비상등 깜빡 */}
      <div className={`absolute transition-opacity duration-300 ${live.done ? 'opacity-0' : ''}`} style={pct(cur.x, cur.y)}>
        <span className="absolute left-0 top-0 h-2 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/20 blur-[2px]" aria-hidden="true" />
        <span
          className={`absolute left-0 top-0 block -translate-x-1/2 -translate-y-[88%] ${reduce ? '' : live.moving ? 'van-drive' : 'van-idle'}`}
          aria-hidden="true"
        >
          <span className={`block transition-transform duration-300 motion-reduce:transition-none ${faceLeft ? '-scale-x-100' : ''}`}>
            <DeliveryVan moving={live.moving && !reduce} />
          </span>
        </span>
        <span className="absolute bottom-9 left-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[12px] font-semibold text-white">
          {row.driver}
        </span>
      </div>

      {/* 운송 정보 */}
      <div className="absolute bottom-3 right-3 rounded-xl bg-white/95 px-3.5 py-2.5 shadow-sm ring-1 ring-slate-200">
        <p className="text-[13px] text-slate-600">
          {row.driver} · {row.car}
        </p>
        <p className="mt-0.5 text-[15px] font-bold">
          {row.from} → {row.to}
        </p>
        <p className="mt-1 text-[12px] text-slate-600">위치는 5~10분마다 갱신돼요</p>
      </div>

      {/* 위치 갱신 연출 멈춤 (계속 움직이므로) */}
      {!reduce && <PauseToggle paused={paused} onToggle={onTogglePause} className="absolute left-3 top-3 z-10" />}

      {/* 배송 완료 팝업 */}
      <div
        className={`absolute inset-0 flex items-center justify-center bg-slate-900/10 transition-opacity duration-300 motion-reduce:transition-none ${live.done ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        aria-hidden={!live.done}
      >
        <div className={`flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-[0_16px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-200 transition-transform duration-300 ease-out motion-reduce:transition-none ${live.done ? 'translate-y-0 scale-100' : 'translate-y-2 scale-95'}`}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>
          </span>
          <span>
            <span className="block text-[17px] font-bold">배송 완료</span>
            <span className="block text-[13px] text-slate-600">
              {row.driver} · {row.to} 도착 {fmtClock(live.clock)}
            </span>
          </span>
        </div>
      </div>

      {/* 갱신 상태 */}
      <div className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-[13px] font-semibold shadow-sm ring-1 ring-slate-200">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          {!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <span className="text-slate-900">
          마지막 갱신 <span className="tabular-nums">{fmtClock(live.clock)}</span>
        </span>
      </div>

    </div>
  )
}

function MapLabel({ style, className, children }) {
  return (
    <span style={style} className={`absolute whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[12px] font-bold text-slate-800 ${className}`}>
      {children}
    </span>
  )
}

/*
 * 지도 위 택배차 (옆모습, 오른쪽을 봄). moving 이면 바퀴가 돌고 뒤로 속도선 · 먼지,
 * 서 있으면 배기 연기가 피어오르고 지붕 비상등이 깜빡 (index.css van-*)
 */
function DeliveryVan({ moving }) {
  return (
    <svg viewBox="0 0 64 40" width="52" height="33" className="overflow-visible drop-shadow-[0_2px_3px_rgba(15,23,42,0.25)]">
      {/* 달릴 때: 뒤쪽 속도선 · 먼지 */}
      {moving && (
        <g className="van-speed" stroke="#6366F1" strokeWidth="2.2" strokeLinecap="round" opacity="0.7">
          <line x1="-14" y1="14" x2="-4" y2="14" />
          <line x1="-20" y1="21" x2="-6" y2="21" />
          <line x1="-12" y1="28" x2="-4" y2="28" />
        </g>
      )}
      {moving && <circle className="van-dust" cx="2" cy="34" r="3" fill="#CBD5E1" />}
      {/* 서 있을 때: 배기 연기 */}
      {!moving && (
        <g fill="#94A3B8">
          <circle className="van-smoke" cx="0" cy="31" r="2.6" />
          <circle className="van-smoke [animation-delay:0.6s]" cx="0" cy="31" r="2.2" />
        </g>
      )}
      {/* 짐칸 */}
      <rect x="2" y="4" width="38" height="26" rx="3" fill="#FFFFFF" stroke="#4338CA" strokeWidth="2" />
      <rect x="2" y="21" width="38" height="4" fill="#4338CA" />
      {/* 상자 표시 */}
      <g transform="translate(14 8)" fill="none" stroke="#4338CA" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M0 3 L7 0 L14 3 L14 10 L7 13 L0 10 Z" />
        <path d="M0 3 L7 6 L14 3 M7 6 V13" />
      </g>
      {/* 운전석 */}
      <path d="M40 10 H51 Q55 10 57 15 L61 22 V30 H40 Z" fill="#4338CA" />
      <path d="M43 13 H50 Q52 13 53.5 16 L56 21 H43 Z" fill="#C7D2FE" />
      <rect x="58" y="24" width="3.5" height="3" rx="1" fill="#FDE68A" />
      {/* 지붕 비상등 (서 있을 때 깜빡) */}
      <rect x="45" y="7" width="6" height="3" rx="1.2" fill="#F59E0B" className={moving ? 'opacity-30' : 'van-hazard'} />
      {/* 바퀴 */}
      {[14, 50].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="31" r="6" fill="#0F172A" />
          <g className={moving ? 'van-wheel' : ''} style={{ transformOrigin: `${cx}px 31px` }}>
            <circle cx={cx} cy="31" r="2.6" fill="#CBD5E1" />
            <rect x={cx - 0.7} y="26.5" width="1.4" height="9" fill="#475569" />
          </g>
        </g>
      ))}
    </svg>
  )
}
