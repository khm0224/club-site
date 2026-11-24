import { useEffect, useRef, useState } from 'react'
import TruckPhoto from '../../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../../components/trucks/truckImages'
import { FOCUS } from '../../components/common/ui'
import { VEHICLE_TYPES } from '../../utils/format'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { useInView } from './shared'

/*
 * 차량 안내 (#vehicle): 차종 5개 카드 + "요청은 모든 기사님에게 보이고, 맞는 차만 지원" 예시
 * - 카드는 실제로 누르는 버튼: 고른 차종으로 아래 예시 요청이 바뀌고 다시 재생됨 (마우스 · 키보드 · 터치 모두 같은 반응)
 * - 예시: 요청 카드가 기사님 6명에게 퍼짐 → 모두 "봤어요" → 차종 · 톤수가 맞는 기사님만 "지원 가능"
 *   판정은 백엔드 Vehicle.canCarry 의 차종 · 톤수 부분과 같음: 같은 차종이거나 대신 가능한 차종(탑차 ← 윙바디, 냉장탑차 ← 냉동탑차),
 *   그리고 톤수가 요청 톤수 이상. (리프트 · 차량 상태 같은 다른 조건은 이 예시에서 다루지 않는다고 밝힘)
 * - 처음 화면에 들어올 때 한 번, 카드를 고를 때마다 한 번 (2초 안). 움직임 줄이기면 결과만.
 */

// 사진: 탑차는 윙바디 사진(닫힌 상자), 냉동탑차는 냉장탑차 사진을 같이 씀 → 이름 옆 작은 그림으로 구분
const MARK = {
  CARGO: 'M3 15h12V9H3zM15 11h3l3 3v1h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 위가 열린 적재함
  BOX: 'M3 6h12v9H3zM15 10h3l3 3v2h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 닫힌 상자
  WING_BODY: 'M3 10l6-5 6 5M3 10v5h12v-5M15 11h3l3 3v1h-6M6 18a1.5 1.5 0 100-3M17 18a1.5 1.5 0 100-3', // 날개 열림
  REFRIGERATED: 'M12 4a2 2 0 00-2 2v8.5a3.5 3.5 0 104 0V6a2 2 0 00-2-2zM12 11v5', // 온도계
  FREEZER: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5', // 눈송이
}
const TYPES = VEHICLE_TYPES.map((v) => ({ ...v, mark: MARK[v.value] }))
const label = (t) => VEHICLE_TYPES.find((v) => v.value === t)?.label ?? t

// 대신 가능한 차종 (Vehicle.substitutes 와 같음)
const SUBSTITUTES = { BOX: ['WING_BODY'], REFRIGERATED: ['FREEZER'] }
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

export default function VehicleMatch() {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const seen = useInView(ref, { threshold: 0.45, once: true })
  const [req, setReq] = useState('REFRIGERATED')
  const [stage, setStage] = useState(0) // 0 요청 퍼짐 · 1 모두 봤어요 · 2 결과
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (reduce || !seen || stage >= 2) return undefined
    const t = setTimeout(() => setStage((s) => s + 1), stage === 0 ? 650 : 750)
    return () => clearTimeout(t)
  }, [reduce, seen, stage, run])

  const pick = (t) => { setReq(t); setStage(0); setRun((n) => n + 1) }
  const st = reduce ? 2 : stage
  const okCount = FLEET.filter((c) => verdict(req, c).ok).length

  return (
    <div ref={ref}>
      <div role="group" aria-label="요청 차종 고르기 (고르면 아래 예시가 바뀌어요)" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
        {TYPES.map((v) => (
          <TypeCard key={v.value} v={v} on={v.value === req} onPick={() => pick(v.value)} />
        ))}
      </div>

      {/* 요청이 퍼지고 맞는 차만 지원 가능 */}
      <div className="mt-6 grid items-center gap-4 rounded-3xl bg-white p-4 ring-1 ring-slate-200 sm:p-5 lg:grid-cols-[15rem_4.5rem_minmax(0,1fr)] lg:gap-0">
        <div key={`req-${run}`} className="rounded-2xl bg-slate-900 px-5 py-4 text-white motion-safe:animate-[co-pop_320ms_var(--co-eo)_both]">
          <p className="text-[14px] font-semibold text-indigo-200">새 요청 · 예시</p>
          <p className="mt-1 text-[20px] font-bold leading-7">{label(req)} {REQ_TON}톤 이상</p>
          <p className="mt-1 text-[14px] text-slate-300">모든 기사님에게 보여요</p>
        </div>

        {/* 퍼지는 신호 (PC) */}
        <div className="relative mx-2 hidden h-0.5 bg-slate-200 lg:block" aria-hidden="true">
          <span key={`beam-${run}`} className={`absolute -top-[3px] left-0 h-2 w-2 rounded-full bg-indigo-600 ${reduce || !seen ? 'opacity-0' : 'ln-beam'}`} />
          <svg viewBox="0 0 8 10" width="8" height="10" className="absolute -right-1 -top-[4px] fill-slate-300"><path d="M0 0l8 5-8 5z" /></svg>
        </div>

        <div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:gap-2.5">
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
                  className={`flex min-h-[64px] flex-col items-start justify-center gap-1 rounded-xl sm:flex-row sm:items-center sm:justify-between sm:gap-2 px-3 py-2 ring-1 transition-[background-color,box-shadow,color] duration-300 ease-out motion-reduce:transition-none ${ok ? 'bg-indigo-50 ring-indigo-300' : 'bg-white ring-slate-200'}`}
                >
                  <span className="min-w-0">
                    <span className="block text-[14px] text-slate-600">{c.name}</span>
                    <span className={`block truncate text-[16px] font-bold transition-colors duration-300 motion-reduce:transition-none ${no ? 'text-slate-600' : 'text-slate-900'}`}>{label(c.type)} {c.ton}톤</span>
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
      </div>
      <p className="mt-2.5 text-[14px] text-slate-600">
        예시예요. 차종과 톤수만 따져 봤어요 ({label(req)} {REQ_TON}톤 이상 요청 → 기사님 6명 중 {okCount}명 지원 가능).
      </p>
    </div>
  )
}

/** 차종 카드 (버튼): 마우스를 올리거나 · 키보드로 오거나 · 고르면 살짝 떠오르고 차가 앞으로 */
function TypeCard({ v, on, onPick }) {
  const Photo = v.value === 'BOX' ? BoxVanPhoto : TruckPhoto
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl max-sm:last:col-span-2 bg-white text-left ring-1 transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_16px_40px_rgba(15,23,42,0.10)] focus-visible:-translate-y-1 focus-visible:shadow-[0_16px_40px_rgba(15,23,42,0.10)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0 ${FOCUS} ${on ? '-translate-y-1 shadow-[0_16px_40px_rgba(15,23,42,0.10)] ring-2 ring-indigo-700' : 'ring-slate-200'}`}
    >
      <span className="flex h-[150px] items-end justify-center bg-gradient-to-b from-sky-50 to-indigo-50 px-4 pb-2.5">
        <Photo
          type={v.value}
          imgClassName="max-h-[124px] !w-auto mx-auto"
          className={`w-full max-w-[220px] transition-transform duration-500 ease-out group-hover:-translate-x-1.5 group-hover:scale-[1.04] group-focus-visible:-translate-x-1.5 group-focus-visible:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:transform-none ${on ? '-translate-x-1.5 scale-[1.04]' : ''}`}
        />
      </span>
      <span className="flex flex-1 flex-col px-4 pb-3.5 pt-3">
        <span className="flex items-center gap-1.5 text-[18px] font-bold text-slate-900">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={on ? 'text-indigo-700' : 'text-slate-500'} aria-hidden="true"><path d={v.mark} /></svg>
          {v.label}
        </span>
        <span className="mt-0.5 text-[15px] leading-snug text-slate-600">{v.hint}</span>
      </span>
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
