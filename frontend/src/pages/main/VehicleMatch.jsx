import { useEffect, useRef, useState } from 'react'
import TruckPhoto from '../../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../../components/trucks/truckImages'
import { FOCUS } from '../../components/common/ui'
import { VEHICLE_TYPES } from '../../utils/format'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { useInView } from './shared'

/*
 * 차량 안내 (#vehicle): 가운데 한 대에 집중하는 차종 넘기기 + "요청은 모든 기사님에게 보이고, 맞는 차만 지원" 예시
 * - 위: 가운데 카드 하나가 크게, 양옆 두 대씩은 작게(85% · 64%) 보임 → 무엇이 있는지는 보이되 눈은 가운데로.
 *   좌우 화살표(44px) · 아래 차종 이름 줄(누르면 바로 그 차) · 이름 줄에서 ← → · 옆 카드 누르기로 넘김. 끝에서 처음으로 돌아감(5대 원형).
 *   옆 카드는 사진만 살짝 옅게, 이름 글자는 흐리게 하지 않음.
 * - 가운데 차가 바뀌면 아래 예시 요청도 그 차종으로 바뀌고 다시 재생: 요청 카드가 기사님 6명에게 퍼짐 → 모두 "봤어요" → 차종 · 톤수가 맞는 기사님만 "지원 가능"
 *   판정은 백엔드 Vehicle.canCarry 의 차종 · 톤수 부분과 같음: 같은 차종이거나 대신 가능한 차종(탑차 ← 윙바디, 냉장탑차 ← 냉동탑차),
 *   그리고 톤수가 요청 톤수 이상. (리프트 · 차량 상태 같은 다른 조건은 이 예시에서 다루지 않는다고 밝힘)
 * - 넘기는 움직임은 transform · opacity 만(450ms). 움직임 줄이기면 바로 바뀌고 예시는 결과만.
 */

// 사진: 탑차는 냉장탑차 사진의 냉동기를 덮은 것(BoxVanPhoto), 냉동탑차는 냉장탑차 사진을 같이 씀 → 이름 옆 작은 그림으로 구분
const MARK = {
  CARGO: 'M3 15h12V9H3zM15 11h3l3 3v1h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 위가 열린 적재함
  BOX: 'M3 6h12v9H3zM15 10h3l3 3v2h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 닫힌 상자
  WING_BODY: 'M3 10l6-5 6 5M3 10v5h12v-5M15 11h3l3 3v1h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 날개 열림
  REFRIGERATED: 'M12 4a2 2 0 00-2 2v8.5a3.5 3.5 0 104 0V6a2 2 0 00-2-2zM12 11v5', // 온도계
  FREEZER: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5', // 눈송이
}
const TYPES = VEHICLE_TYPES.map((v) => ({ ...v, mark: MARK[v.value] }))
const N = TYPES.length
const label = (t) => VEHICLE_TYPES.find((v) => v.value === t)?.label ?? t

// 대신 가능한 차종 (Vehicle.substitutes 와 같음)
const SUBSTITUTES = { BOX: ['WING_BODY'], REFRIGERATED: ['FREEZER'] }
const canTake = (t) => [t, ...(SUBSTITUTES[t] ?? [])].map(label).join(' · ')
const REQ_TON = 2.5
const FLEET = [
  { name: '기사 A', type: 'CARGO', ton: 5 },
  { name: '기사 B', type: 'CARGO', ton: 1 },
  { name: '기사 C', type: 'WING_BODY', ton: 2.5 },
  { name: '기사 D', type: 'BOX', ton: 5 },
  { name: '기사 E', type: 'REFRIGERATED', ton: 1 },
  { name: '기사 F', type: 'FREEZER', ton: 5 },
]
const verdict = (req, car) => {
  if (car.type !== req && !SUBSTITUTES[req]?.includes(car.type)) return { ok: false, why: '차종이 달라요' }
  if (car.ton < REQ_TON) return { ok: false, why: '톤수가 모자라요' }
  return { ok: true, why: '지원 가능' }
}

// 가운데에서 몇 칸 떨어졌는지 (-2 ~ 2, 원형)
const offsetOf = (i, cur) => ((((i - cur) % N) + N + 2) % N) - 2
// 칸별 위치 (카드 폭 기준 %) · 크기 · 겹침 순서 · 사진 진하기
const SLOT = {
  0: { x: 0, s: 1, z: 30, img: 1 },
  1: { x: 88, s: 0.85, z: 20, img: 0.8 },
  2: { x: 150, s: 0.64, z: 10, img: 0.6 },
}

export default function VehicleMatch() {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const stripRef = useRef(null)
  const seen = useInView(ref, { threshold: 0.45, once: true })
  const [nav, setNav] = useState({ cur: 3, prev: 3 }) // 처음은 냉장탑차
  const [stage, setStage] = useState(0) // 0 요청 퍼짐 · 1 모두 봤어요 · 2 결과
  const [run, setRun] = useState(0)
  const req = TYPES[nav.cur].value

  useEffect(() => {
    if (reduce || !seen || stage >= 2) return undefined
    const t = setTimeout(() => setStage((s) => s + 1), stage === 0 ? 650 : 750)
    return () => clearTimeout(t)
  }, [reduce, seen, stage, run])

  const goTo = (i, focus = false) => {
    const next = ((i % N) + N) % N
    if (next === nav.cur) return
    setNav((n) => ({ cur: next, prev: n.cur }))
    setStage(0)
    setRun((r) => r + 1)
    if (focus) requestAnimationFrame(() => stripRef.current?.querySelectorAll('button')[next]?.focus())
  }
  const onStripKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(nav.cur + 1, true) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(nav.cur - 1, true) }
    if (e.key === 'Home') { e.preventDefault(); goTo(0, true) }
    if (e.key === 'End') { e.preventDefault(); goTo(N - 1, true) }
  }

  const st = reduce ? 2 : stage
  const okCount = FLEET.filter((c) => verdict(req, c).ok).length

  return (
    <div ref={ref}>
      {/* 넘기기 (그림 · 넘기는 단추). 화면 읽기는 아래 이름 줄 + 알림 한 줄로. 맨 끝 카드가 화면 끝에서 잘리는 곳은 옅게 사라지게 */}
      <div className="relative [mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]">
        <div className="relative mx-auto h-[284px] w-[min(380px,74vw)] sm:h-[262px]">
          {TYPES.map((v, i) => {
            const off = offsetOf(i, nav.cur)
            const was = offsetOf(i, nav.prev)
            const wrapped = Math.abs(off - was) > 2 // 반대쪽 끝으로 건너가는 카드: 미끄러지지 않고 그 자리에서 나타남
            const slot = SLOT[Math.abs(off)]
            const center = off === 0
            return (
              <button
                key={v.value}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => goTo(i)}
                style={{ transform: `translateX(${Math.sign(off) * slot.x}%) scale(${slot.s})`, zIndex: slot.z }}
                className={`absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-white text-left ring-1 ease-out motion-reduce:transition-none ${wrapped ? 'transition-none motion-safe:animate-[co-fade_300ms_ease-out_both]' : 'transition-[transform,box-shadow] duration-[450ms]'} ${center ? 'cursor-default shadow-[0_16px_40px_rgba(15,23,42,0.10)] ring-2 ring-indigo-700' : 'cursor-pointer ring-slate-200 hover:ring-slate-300'}`}
              >
                <span className="flex h-[168px] shrink-0 items-end justify-center bg-gradient-to-b from-sky-50 to-indigo-50 px-5 pb-2.5">
                  <span className="block w-full max-w-[260px] transition-opacity duration-[450ms] motion-reduce:transition-none" style={{ opacity: slot.img }}>
                    {v.value === 'BOX' ? <BoxVanPhoto imgClassName="max-h-[146px] !w-auto mx-auto" /> : <TruckPhoto type={v.value} imgClassName="max-h-[146px] !w-auto mx-auto" />}
                  </span>
                </span>
                <span className="flex flex-1 flex-col px-5 pb-3.5 pt-3">
                  <span className="flex items-center gap-2 text-[22px] font-bold leading-7 text-slate-900">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={center ? 'text-indigo-700' : 'text-slate-500'} aria-hidden="true"><path d={v.mark} /></svg>
                    {v.label}
                    <span className="ml-auto text-[15px] font-medium text-slate-600">{v.hint}</span>
                  </span>
                  {/* 이 차종 요청에 지원할 수 있는 차 (가운데 카드에서만 진하게) */}
                  <span className={`mt-1.5 text-[15px] leading-snug transition-opacity duration-300 motion-reduce:transition-none ${center ? 'text-slate-700 opacity-100' : 'opacity-0'}`}>
                    이 차종 요청엔 <b className="font-semibold text-slate-900">{canTake(v.value)}</b> 기사님이 지원해요
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        {/* 좌우 넘기기 단추: 가운데 카드 바로 바깥 */}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-40 flex w-[min(380px,74vw)] -translate-x-1/2 items-center justify-between">
          <ArrowBtn dir={-1} onClick={() => goTo(nav.cur - 1)} label={`이전 차종: ${TYPES[(nav.cur + N - 1) % N].label}`} />
          <ArrowBtn dir={1} onClick={() => goTo(nav.cur + 1)} label={`다음 차종: ${TYPES[(nav.cur + 1) % N].label}`} />
        </div>
      </div>

      {/* 차종 이름 줄: 무엇이 있는지 한눈에 + 바로 고르기 (← → · Home · End) */}
      <div ref={stripRef} role="group" aria-label="차종 고르기 (고르면 아래 예시가 바뀌어요)" onKeyDown={onStripKey} className="mt-3 flex flex-wrap justify-center gap-x-1 gap-y-1">
        {TYPES.map((v, i) => {
          const on = i === nav.cur
          return (
            <button
              key={v.value}
              type="button"
              aria-pressed={on}
              tabIndex={on ? 0 : -1}
              onClick={() => goTo(i)}
              className={`relative inline-flex h-11 items-center rounded-lg px-3.5 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'text-slate-900' : 'text-slate-600 hover:bg-white hover:text-slate-900'}`}
            >
              {v.label}
              <span aria-hidden="true" className={`absolute inset-x-3.5 bottom-1.5 h-0.5 origin-center rounded-full bg-indigo-700 transition-[opacity,scale] duration-300 motion-reduce:transition-none ${on ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'}`} />
            </button>
          )
        })}
      </div>
      <p className="sr-only" aria-live="polite">{TYPES[nav.cur].label}, {N}개 중 {nav.cur + 1}번째. 이 차종 요청엔 {canTake(req)} 기사님이 지원해요.</p>

      {/* 요청이 퍼지고 맞는 차만 지원 가능 */}
      <div className="mt-4 grid items-center gap-4 rounded-3xl bg-white p-4 ring-1 ring-slate-200 lg:grid-cols-[14rem_4.5rem_minmax(0,1fr)] lg:gap-0">
        <div key={`req-${run}`} className="rounded-2xl bg-slate-900 px-5 py-3.5 text-white motion-safe:animate-[co-pop_320ms_var(--co-eo)_both]">
          <p className="text-[14px] font-semibold text-indigo-200">새 요청 · 예시</p>
          <p className="mt-0.5 text-[20px] font-bold leading-7">{label(req)} {REQ_TON}톤 이상</p>
          <p className="mt-0.5 text-[14px] text-slate-300">모든 기사님에게 보여요</p>
        </div>

        {/* 퍼지는 신호 (PC) */}
        <div className="relative mx-2 hidden h-0.5 bg-slate-200 lg:block" aria-hidden="true">
          <span key={`beam-${run}`} className={`absolute -top-[3px] left-0 h-2 w-2 rounded-full bg-indigo-600 ${reduce || !seen ? 'opacity-0' : 'ln-beam'}`} />
          <svg viewBox="0 0 8 10" width="8" height="10" className="absolute -right-1 -top-[4px] fill-slate-300"><path d="M0 0l8 5-8 5z" /></svg>
        </div>

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {FLEET.map((c, n) => {
            const v = verdict(req, c)
            const showSeen = st >= 1
            const showVerdict = st >= 2
            const ok = showVerdict && v.ok
            const no = showVerdict && !v.ok
            return (
              <li
                key={c.name}
                style={{ transitionDelay: reduce ? undefined : `${(showVerdict ? 60 : 70) * n}ms` }}
                className={`flex min-h-[56px] flex-col items-start justify-center gap-0.5 rounded-xl px-3 py-1.5 ring-1 transition-[background-color,box-shadow,color] duration-300 ease-out motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between sm:gap-2 ${ok ? 'bg-indigo-50 ring-indigo-300' : 'bg-white ring-slate-200'}`}
              >
                <span className="min-w-0">
                  <span className="block text-[14px] leading-5 text-slate-600">{c.name}</span>
                  <span className={`block truncate text-[16px] font-bold leading-6 transition-colors duration-300 motion-reduce:transition-none ${no ? 'text-slate-600' : 'text-slate-900'}`}>{label(c.type)} {c.ton}톤</span>
                </span>
                <span className="grid shrink-0 justify-items-start text-[14px] font-semibold sm:justify-items-end">
                  {/* 한 칸에 겹쳐 두고 바꿈 (자리 흔들림 없게) */}
                  <span className={`col-start-1 row-start-1 flex items-center gap-1 text-slate-600 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${showSeen && !showVerdict ? 'translate-y-0 opacity-100' : showVerdict ? '-translate-y-1 opacity-0' : 'translate-y-1 opacity-0'}`} style={{ transitionDelay: reduce ? undefined : `${70 * n}ms` }}>
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.5" /></svg>
                    봤어요
                  </span>
                  <span className={`col-start-1 row-start-1 flex items-center gap-1.5 whitespace-nowrap transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${showVerdict ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'} ${v.ok ? 'text-indigo-700' : 'text-slate-600'}`} style={{ transitionDelay: reduce ? undefined : `${60 * n}ms` }}>
                    <span className={`h-2 w-2 rounded-full ${v.ok ? 'bg-indigo-600' : 'bg-slate-400'}`} aria-hidden="true" />
                    {v.why}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="mt-2 text-[14px] text-slate-600">
        예시예요. 차종과 톤수만 따져 봤어요 ({label(req)} {REQ_TON}톤 이상 요청 → 기사님 6명 중 {okCount}명 지원 가능).
      </p>
    </div>
  )
}

/** 좌우 넘기기 단추 (48px 원, 가운데 카드 가장자리에 반쯤 걸침) */
function ArrowBtn({ dir, onClick, label: name }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name}
      className={`pointer-events-auto relative grid h-12 w-12 place-items-center rounded-full bg-white text-slate-900 shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 transition-colors hover:bg-slate-50 active:bg-slate-100 motion-reduce:transition-none ${dir < 0 ? '-ml-6' : '-mr-6'} ${FOCUS}`}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
    </button>
  )
}

/*
 * 탑차 사진: 전용 사진이 아직 없어서, 냉장탑차 사진에서 적재함 앞면의 냉동기만 같은 색 판으로 덮어 "닫힌 상자" 화물차로 보여 줌.
 * (윙바디 사진은 날개가 열려 있어서 탑차로 쓰지 않음. 냉장탑차 · 냉동탑차 카드는 원래 사진 그대로)
 * 덮는 판 좌표는 원본 픽셀(439×254) 기준. 그림 안 색이라 hex (design.md 2.1 예외)
 */
function BoxVanPhoto({ className = '', imgClassName = '' }) {
  const t = TRUCK_IMG.REFRIGERATED
  return (
    <span className={`relative block ${className}`}>
      <span className="absolute inset-x-[8%] bottom-[1%] h-[9%] rounded-[50%] bg-slate-900/20 blur-[6px]" aria-hidden="true" />
      <span className="relative mx-auto block w-fit">
        <img src={t.src} width={t.w} height={t.h} alt="" draggable="false" loading="lazy" decoding="async" className={`relative block h-auto w-full select-none ${imgClassName}`} />
        <svg viewBox={`0 0 ${t.w} ${t.h}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="box-van-front" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#E8ECF1" />
              <stop offset="1" stopColor="#D3D9E1" />
            </linearGradient>
          </defs>
          <path d="M113 9 L216 2.5 L218 52 L114 53 Z" fill="url(#box-van-front)" />
          <path d="M216 2.5 L218 52" stroke="#BCC5D1" strokeWidth="1.2" />
          <path d="M113 9 L216 2.5" stroke="#F8FAFC" strokeWidth="1.4" />
        </svg>
      </span>
    </span>
  )
}
