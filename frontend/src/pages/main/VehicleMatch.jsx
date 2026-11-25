import { useRef, useState } from 'react'
import TruckPhoto from '../../components/trucks/TruckPhoto'
import { TRUCK_IMG } from '../../components/trucks/truckImages'
import { FOCUS } from '../../components/common/ui'
import { VEHICLE_TYPES } from '../../utils/format'

/*
 * 차량 안내 (#vehicle): 가운데 한 대에 집중하는 차종 넘기기 + "요청은 모든 기사님에게 보이고, 맞는 차만 지원" 예시
 * - 위: 가운데 카드 하나가 크게, 양옆 두 대씩은 작게(85% · 64%) 보임 → 무엇이 있는지는 보이되 눈은 가운데로.
 *   아래 차종 이름 줄(누르면 바로 그 차) · 그 양옆 좌우 화살표(44px, 가운데 카드를 가리지 않게) · 이름 줄에서 ← → · 옆 카드 누르기로 넘김. 끝에서 처음으로 돌아감(5대 원형).
 *   옆 카드는 사진만 살짝 옅게, 이름 글자는 흐리게 하지 않음.
 * - 차량에 집중: 가운데 카드를 크게(사진 크게 · 차종 이름 · 어떤 차인지 · 이 차종 요청에 지원하는 차 · 톤수), 아래 예시 판은 두지 않음
 *   같은 차종이거나 상온 탑차에 윙바디를 대신 사용할 수 있음. 냉장·냉동 간 대체는 허용하지 않음.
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
// 이 다섯 칸 연출은 전용 안내 그림이 있는 차종만 사용한다.
const TYPES = VEHICLE_TYPES.filter(v => MARK[v.value]).map((v) => ({ ...v, mark: MARK[v.value] }))
const N = TYPES.length
const label = (t) => VEHICLE_TYPES.find((v) => v.value === t)?.label ?? t

// 전용 차량 간 대체는 금지하고 같은 차체의 겸용 차량은 양쪽 온도에 허용한다.
const SUBSTITUTES = {
  BOX: ['WING_BODY'], REFRIGERATED: ['DUAL_TEMP_BOX'], FREEZER: ['DUAL_TEMP_BOX'],
  REFRIGERATED_WING_BODY: ['DUAL_TEMP_WING_BODY'], FREEZER_WING_BODY: ['DUAL_TEMP_WING_BODY'],
}
const canTake = (t) => [t, ...(SUBSTITUTES[t] ?? [])].map(label).join(' · ')
// 가운데에서 몇 칸 떨어졌는지 (-2 ~ 2, 원형)
const offsetOf = (i, cur) => ((((i - cur) % N) + N + 2) % N) - 2
// 칸별 위치 (카드 폭 기준 %) · 크기 · 겹침 순서 · 사진 진하기
const SLOT = {
  0: { x: 0, s: 1, z: 30, img: 1 },
  1: { x: 80, s: 0.8, z: 20, img: 0.75 },
  2: { x: 138, s: 0.6, z: 10, img: 0.55 },
}

export default function VehicleMatch() {
  const ref = useRef(null)
  const stripRef = useRef(null)
  const [nav, setNav] = useState({ cur: 3, prev: 3 }) // 처음은 냉장탑차
  const req = TYPES[nav.cur].value

  const goTo = (i, focus = false) => {
    const next = ((i % N) + N) % N
    if (next === nav.cur) return
    setNav((n) => ({ cur: next, prev: n.cur }))
    if (focus) requestAnimationFrame(() => stripRef.current?.querySelectorAll('button')[next]?.focus())
  }
  const onStripKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(nav.cur + 1, true) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(nav.cur - 1, true) }
    if (e.key === 'Home') { e.preventDefault(); goTo(0, true) }
    if (e.key === 'End') { e.preventDefault(); goTo(N - 1, true) }
  }


  return (
    <div ref={ref}>
      {/* 넘기기 (그림 · 넘기는 단추). 화면 읽기는 아래 이름 줄 + 알림 한 줄로. 맨 끝 카드가 화면 끝에서 잘리는 곳은 옅게 사라지게 */}
      <div className="relative [mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]">
        <div className="relative mx-auto h-[408px] w-[min(540px,78vw)]">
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
                <span className="relative flex h-[270px] shrink-0 items-end justify-center overflow-hidden bg-[radial-gradient(120%_90%_at_50%_100%,#e0e7ff_0%,#f0f9ff_55%,#f8fafc_100%)] px-6 pb-4">
                  {/* 바닥 선 · 옅은 그림자 자리 */}
                  <span aria-hidden="true" className="absolute inset-x-8 bottom-4 h-px bg-gradient-to-r from-transparent via-slate-300 to-transparent" />
                  <span className="relative block w-full max-w-[430px] transition-opacity duration-[450ms] motion-reduce:transition-none" style={{ opacity: slot.img }}>
                    {v.value === 'BOX' ? <BoxVanPhoto imgClassName="max-h-[236px] !w-auto mx-auto" /> : <TruckPhoto type={v.value} imgClassName="max-h-[236px] !w-auto mx-auto" />}
                  </span>
                </span>
                <span className="flex flex-1 flex-col px-6 pb-5 pt-4">
                  <span className="flex items-center gap-2.5 text-[26px] font-bold leading-8 text-slate-900">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={center ? 'text-indigo-700' : 'text-slate-500'} aria-hidden="true"><path d={v.mark} /></svg>
                    {v.label}
                    <span className="ml-auto text-[16px] font-medium text-slate-600">{v.hint}</span>
                  </span>
                  {/* 가운데 카드에서만: 이 차종 요청에 지원하는 차 · 고를 수 있는 톤수 */}
                  <span className={`mt-3 grid gap-2 text-[15px] leading-6 transition-opacity duration-300 motion-reduce:transition-none ${center ? 'opacity-100' : 'opacity-0'}`}>
                    <span className="flex items-baseline gap-3"><span className="w-[72px] shrink-0 text-slate-600">지원하는 차</span><b className="font-semibold text-slate-900">{canTake(v.value)}</b></span>
                    <span className="flex items-center gap-3"><span className="w-[72px] shrink-0 text-slate-600">톤수</span>
                      <span className="flex gap-1.5">{['1톤', '2.5톤', '5톤'].map((t) => <span key={t} className="inline-flex h-7 items-center rounded-md bg-slate-100 px-2.5 text-[14px] font-semibold text-slate-800">{t}</span>)}</span>
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 이름 줄 양옆에 좌우 넘기기 단추 (가운데 카드를 가리지 않게) + 차종 이름 줄: 무엇이 있는지 한눈에 + 바로 고르기 (← → · Home · End) */}
      <div className="mt-3 flex items-center justify-center gap-2 sm:gap-4">
      <ArrowBtn dir={-1} onClick={() => goTo(nav.cur - 1)} label={`이전 차종: ${TYPES[(nav.cur + N - 1) % N].label}`} />
      <div ref={stripRef} role="group" aria-label="차종 고르기 (고르면 아래 예시가 바뀌어요)" onKeyDown={onStripKey} className="flex flex-wrap justify-center gap-x-1 gap-y-1">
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
      <ArrowBtn dir={1} onClick={() => goTo(nav.cur + 1)} label={`다음 차종: ${TYPES[(nav.cur + 1) % N].label}`} />
      </div>
      <p className="sr-only" aria-live="polite">{TYPES[nav.cur].label}, {N}개 중 {nav.cur + 1}번째. 이 차종 요청엔 {canTake(req)} 기사님이 지원해요.</p>

    </div>
  )
}

/** 좌우 넘기기 단추 (44px 원, 차종 이름 줄 양옆) */
function ArrowBtn({ dir, onClick, label: name }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-slate-900 ring-1 ring-slate-300 transition-colors hover:bg-slate-50 active:bg-slate-100 motion-reduce:transition-none ${FOCUS}`}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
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
