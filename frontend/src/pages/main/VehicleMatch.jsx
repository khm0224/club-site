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
 *   아래 차종 이름 줄(누르면 바로 그 차) · 그 양옆 좌우 화살표(44px, 가운데 카드를 가리지 않게) · 이름 줄에서 ← → · 옆 카드 누르기로 넘김. 끝에서 처음으로 돌아감(5대 원형).
 *   옆 카드는 사진만 살짝 옅게, 이름 글자는 흐리게 하지 않음.
 * - 가운데 차가 바뀌면 아래 예시도 그 차종으로 다시 재생: 화주 노트북에서 [요청 올리기]를 누름 → 신호가 기사님 휴대폰 6대로 →
 *   모두 받아 봄(화면이 켜지고 새 요청) → 차종 · 톤수가 맞는 휴대폰만 밝게 "지원 가능 · 지원하기", 나머지는 화면이 어두워지며 아래에 이유
 *   (요청은 모든 기사님에게 보이는 것이 사실이라 모두 한 번 켜졌다가, 지원할 수 있는 기사님만 남는 것으로 그림)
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
    const t = setTimeout(() => setStage((s) => s + 1), stage === 0 ? 1100 : 1000)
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

      {/* 화주 노트북에서 요청을 올리면 → 신호가 기사님 휴대폰 6대로 → 모두 받아 봄(화면이 잠깐 켜짐) → 차종 · 톤수가 맞는 휴대폰만 밝게 "지원 가능 · 지원하기", 나머지는 화면이 어두워짐 */}
      <div className="mt-4 grid items-center gap-5 rounded-3xl bg-white p-5 ring-1 ring-slate-200 lg:grid-cols-[15rem_3.5rem_minmax(0,1fr)] lg:gap-0">
        <MiniLaptop key={`lap-${run}`} req={req} sent={st >= 1 || reduce} pressing={!reduce && seen && st === 0} />

        {/* 퍼지는 신호 (PC) */}
        <div className="relative mx-1 hidden h-0.5 bg-slate-200 lg:block" aria-hidden="true">
          <span key={`beam-${run}`} className={`absolute -top-[3px] left-0 h-2 w-2 rounded-full bg-indigo-600 ${reduce || !seen ? 'opacity-0' : 'ln-beam'}`} />
          <svg viewBox="0 0 8 10" width="8" height="10" className="absolute -right-1 -top-[4px] fill-slate-300"><path d="M0 0l8 5-8 5z" /></svg>
        </div>

        <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6 lg:pl-2">
          {FLEET.map((c, n) => (
            <MiniPhone key={c.name} car={c} req={req} n={n} stage={reduce ? 2 : seen ? st : -1} reduce={reduce} />
          ))}
        </ul>
      </div>
      <p className="mt-2 text-[14px] text-slate-600">
        예시예요. 차종과 톤수만 따져 봤어요 ({label(req)} {REQ_TON}톤 이상 요청 → 기사님 6명 중 {okCount}명 지원 가능).
      </p>
    </div>
  )
}

/** 화주 노트북 (작은 그림): 새 운송 요청 · 조건 · [요청 올리기] → 누르면 "올렸어요" */
function MiniLaptop({ req, sent, pressing }) {
  return (
    <div className="mx-auto w-[240px]" aria-hidden="true">
      <div className="rounded-t-[14px] rounded-b-[3px] bg-[linear-gradient(180deg,#34373f,#15171c)] p-[7px] pb-[9px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
        <div className="relative h-[140px] overflow-hidden rounded-[5px] bg-page">
          <div className="flex h-6 items-center gap-1 border-b border-slate-200 bg-white px-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff5f57]" /><span className="h-1.5 w-1.5 rounded-full bg-[#febc2e]" /><span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
          </div>
          <div className="px-3 pt-2">
            <p className="text-[14px] font-bold leading-5 text-slate-900">새 운송 요청</p>
            <p className="mt-1 inline-flex h-6 items-center rounded-md bg-white px-2 text-[14px] font-semibold text-slate-800 ring-1 ring-slate-200">{label(req)} {REQ_TON}톤 이상</p>
            <span
              className={`mt-2 flex h-8 items-center justify-center gap-1 rounded-md text-[14px] font-bold text-white transition-[background-color,transform] duration-300 motion-reduce:transition-none ${sent ? 'bg-emerald-600' : 'bg-indigo-700'}`}
              style={{ transform: pressing ? 'scale(0.96)' : 'none' }}
            >
              {sent ? <><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>올렸어요</> : '요청 올리기'}
            </span>
          </div>
          {/* 마우스 화살표: 단추 위로 와서 누름 */}
          {pressing && (
            <svg viewBox="0 0 24 24" width="18" height="18" className="absolute left-[120px] top-[96px] drop-shadow motion-safe:animate-[co-up_400ms_ease-out_both]"><path d="M4 2l14 9-6 1.5L9 19z" fill="#0f172a" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
          )}
        </div>
      </div>
      <div className="relative mx-auto h-[9px] w-[114%] -translate-x-[6%] rounded-b-[12px] rounded-t-[2px] bg-[linear-gradient(180deg,#eef0f4,#c3c8d0_60%,#9aa0ab)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
        <span className="absolute left-1/2 top-0 h-[4px] w-[16%] -translate-x-1/2 rounded-b-[6px] bg-[#aeb3bc]" />
      </div>
      <p className="mt-3 text-center text-[14px] font-semibold text-slate-600">화주 · 요청 올리기</p>
    </div>
  )
}

/**
 * 기사님 휴대폰 (작은 그림). stage: -1 꺼짐 · 0 꺼짐(신호 오는 중) · 1 받아 봄(새 요청) · 2 판정
 * 맞는 차: 밝은 화면 + "지원 가능" + [지원하기], 살짝 떠오름 / 안 맞는 차: 화면이 완전히 꺼짐(검정), 아래 이유
 */
function MiniPhone({ car, req, n, stage, reduce }) {
  const v = verdict(req, car)
  const on = stage >= 1
  const judged = stage >= 2
  const ok = judged && v.ok
  const no = judged && !v.ok
  const delay = reduce ? 0 : n * 70
  return (
    <li className="flex flex-col items-center">
      <div
        className="relative w-[96px] rounded-[20px] bg-[linear-gradient(145deg,#454952,#16181d)] p-[5px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)] transition-[transform,box-shadow] duration-500 ease-out motion-reduce:transition-none"
        style={{ transform: ok ? 'translateY(-6px)' : 'none', boxShadow: ok ? '0 18px 30px -12px rgba(67,56,202,0.55), inset 0 0 0 1px rgba(255,255,255,0.1)' : undefined, transitionDelay: `${delay}ms` }}
        aria-hidden="true"
      >
        <div className="relative h-[176px] overflow-hidden rounded-[15px] bg-black">
          <span className="absolute left-1/2 top-[5px] z-20 h-[9px] w-[30px] -translate-x-1/2 rounded-full bg-black" />
          {/* 켜진 화면 */}
          <div className="absolute inset-0 flex flex-col bg-page px-1.5 pt-6 transition-opacity duration-500 motion-reduce:transition-none" style={{ opacity: on ? 1 : 0, transitionDelay: `${delay}ms` }}>
            <div className={`rounded-md border-2 bg-white px-1.5 py-1.5 transition-colors duration-300 motion-reduce:transition-none ${ok ? 'border-indigo-600' : 'border-neutral-900'}`}>
              <p className="text-[14px] font-black leading-5 text-neutral-900">새 요청</p>
              <p className="truncate text-[14px] font-bold leading-5 text-neutral-700">{label(req)}</p>
              <p className="text-[14px] font-bold leading-5 tabular-nums text-neutral-700">{REQ_TON}톤↑</p>
            </div>
            <div className="mt-1.5 grid">
              <span className={`col-start-1 row-start-1 flex h-8 items-center justify-center rounded-md bg-indigo-700 text-[14px] font-black text-white transition-[opacity,transform] duration-300 motion-reduce:transition-none ${ok ? 'opacity-100' : 'opacity-0'}`} style={{ transform: ok ? 'none' : 'translateY(4px)', transitionDelay: `${delay + 120}ms` }}>지원하기</span>
            </div>
          </div>
          {/* 안 맞는 차: 화면이 완전히 꺼짐 (검정) */}
          <div className="absolute inset-0 z-10 bg-black transition-opacity duration-500 motion-reduce:transition-none" style={{ opacity: no ? 1 : 0, transitionDelay: `${delay}ms` }} />
          {/* 유리 반사: 켜진 화면에만 (꺼진 화면은 검정 그대로) */}
          <span className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(125deg,rgba(255,255,255,0.16),rgba(255,255,255,0)_40%)] transition-opacity duration-500 motion-reduce:transition-none" style={{ opacity: on && !no ? 1 : 0, transitionDelay: `${delay}ms` }} />
        </div>
      </div>
      <p className="mt-2.5 text-[14px] leading-5 text-slate-600">{car.name}</p>
      <p className={`text-[15px] font-bold leading-5 transition-colors duration-300 motion-reduce:transition-none ${no ? 'text-slate-500' : 'text-slate-900'}`}>{label(car.type)} {car.ton}톤</p>
      <p className={`mt-1 flex h-5 items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold transition-opacity duration-300 motion-reduce:transition-none ${judged ? 'opacity-100' : 'opacity-0'} ${v.ok ? 'text-indigo-700' : 'text-slate-600'}`} style={{ transitionDelay: `${delay}ms` }}>
        <span className={`h-2 w-2 rounded-full ${v.ok ? 'bg-indigo-600' : 'bg-slate-400'}`} aria-hidden="true" />{v.why}
      </p>
    </li>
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
