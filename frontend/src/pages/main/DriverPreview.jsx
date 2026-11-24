import { useEffect, useRef, useState } from 'react'
import { FOCUS } from '../../components/common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { driveTime, num, perKm, untilText, won } from '../../utils/format'
import { DRIVER_ICON } from '../../utils/driverIcons'
import StatusBox from '../driver/trip-row/StatusBox'
import { Pin } from '../driver/open-list/RouteLabel'
import { ROLE, headlineOf, isFinal, phaseOf, stepsOf, targetOf } from '../driver/ongoing/trip'
import { dayTime, whenParts } from '../driver/open-list/requestText'
import { calcFee, useDesktop } from './shared'
import { IconCheckSmall } from './icons'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
/*
 * 기사 화면 예시: 휴대폰 안에서 지금 기사 앱과 같은 순서로 저절로 진행되는 데모 (배차 콘솔 모양 · 아래 탭 5칸)
 *   요청 찾기 → 요청 상세 [이 요청에 지원하기] → "지원했어요 · 화주가 검토 중이에요" → 선정 알림 →
 *   진행 중 · 수락 대기 [배차 수락] → 출발하기 → 상차지 도착했어요 → 상차 완료 → 하차지 도착했어요 → 하차 완료 → 처음으로
 * 머리글 · "지금:" · 큰 버튼 · 단계 줄 글자는 진행 중 화면이 쓰는 trip.js(headlineOf · phaseOf · stepsOf · ROLE) 그대로.
 * 화면에 보일 때만 움직이고, 움직임 줄이기면 진행 중 한 장면(상차지로 가는 중)에 멈춘다. 금액은 요금 공식 값.
 */
const D0 = new Date()
const pad = (n) => String(n).padStart(2, '0')
const T = (h, m, day = 0) => {
  const d = new Date(D0.getFullYear(), D0.getMonth(), D0.getDate() + day)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h)}:${pad(m)}:00`
}

// 요청 찾기 줄 (요금 = calcFee, 내 차 = 카고 1톤 → 윙바디 2.5톤 요청은 "맞는 차 없음")
const JOBS = [
  { from: '경기 이천시', to: '서울 강남구', km: 35, type: 'CARGO', ton: '1', pickupAt: T(13, 0), dueAt: T(16, 0) },
  { from: '인천 중구', to: '서울 강서구', km: 50, type: 'WING_BODY', ton: '2.5', pickupAt: T(9, 0, 1), dueAt: T(12, 0, 1), noCar: true },
  { from: '서울 성동구', to: '서울 강남구', km: 12, type: 'CARGO', ton: '1', pickupAt: T(15, 0), dueAt: T(17, 0) },
].map((j) => ({ ...j, fee: calcFee({ km: j.km, ton: j.ton, vehicle: j.type }).total }))
const JOB = JOBS[0]
const PLATE = '경기12바3456'

// 진행 중 카드 값 (AssignmentResponse · VisitItem 모양)
const BASE = {
  shipmentAssignmentId: 1, shipmentId: 1024, companyName: '이화물산', tripType: 'ONE_WAY', plateNumber: PLATE,
  pickupAt: JOB.pickupAt, deliveryDueAt: JOB.dueAt, acceptedAt: T(9, 12),
  pickupSido: '경기도', pickupSigungu: '이천시', deliverySido: '서울특별시', deliverySigungu: '강남구',
}
const visit = (role, id, over) => ({ executionId: id, visitRole: role, current: false, arrivedAt: null, completedAt: null, scheduledAt: role === 'PICKUP' ? JOB.pickupAt : JOB.dueAt, ...over })
const RUN = [
  { d: { ...BASE, assignmentStatus: 'ACCEPTED' }, visits: null },
  { d: { ...BASE, assignmentStatus: 'DEPARTED', departedAt: T(11, 40) }, visits: [visit('PICKUP', 1, { current: true }), visit('DELIVERY', 2)] },
  { d: { ...BASE, assignmentStatus: 'DEPARTED', departedAt: T(11, 40) }, visits: [visit('PICKUP', 1, { current: true, arrivedAt: T(12, 52) }), visit('DELIVERY', 2)] },
  { d: { ...BASE, assignmentStatus: 'PICKED_UP', departedAt: T(11, 40), pickedUpAt: T(13, 5) }, visits: [visit('PICKUP', 1, { arrivedAt: T(12, 52), completedAt: T(13, 5) }), visit('DELIVERY', 2, { current: true })] },
  { d: { ...BASE, assignmentStatus: 'PICKED_UP', departedAt: T(11, 40), pickedUpAt: T(13, 5) }, visits: [visit('PICKUP', 1, { arrivedAt: T(12, 52), completedAt: T(13, 5) }), visit('DELIVERY', 2, { current: true, arrivedAt: T(13, 58) })] },
]
const bigLabel = (d, tg) => (d.assignmentStatus === 'ACCEPTED' ? '출발하기' : tg.arrived ? (ROLE[tg.role] ?? ROLE.PICKUP).done : `${(ROLE[tg.role] ?? ROLE.PICKUP).place} 도착했어요`)

// [장면, 머무는 시간(ms)]. tap* = 손가락이 버튼을 누르는 순간
const SCENES = [
  ['list', 1700], ['tapRow', 600], ['detail', 1500], ['tapApply', 650], ['applied', 1700],
  ['selected', 2300], ['pending', 1500], ['tapAccept', 650],
  ['run0', 1500], ['tap0', 600], ['run1', 1400], ['tap1', 600], ['run2', 1400], ['tap2', 600],
  ['run3', 1400], ['tap3', 600], ['run4', 1700], ['tap4', 600], ['done', 2300],
  // 스크롤 이야기 4번째 단계에서만: 요청 찾기에서 운행 스위치를 끔
  ['list2', 1000], ['tapSwitch', 650], ['off', 3000],
]
const sc = (name) => SCENES.findIndex(([n]) => n === name)
const STILL = sc('run1')
const LOOP_LEN = sc('done') + 1 // 혼자 재생할 때는 완료까지만 돌고 처음으로

/*
 * 스크롤 이야기(chapter 0~3, 왼쪽 장점 줄 번호): 단계마다 보여 줄 장면 구간. 단계가 바뀌면 구간 처음부터 재생하고 끝에서 멈춤 (진행 중 구간만 되풀이)
 * 0 운임 먼저: 요청 찾기 · 1 지원 가능: 요청 상세 → 지원 · 2 큰 버튼 하나: 선정 → 수락 → 출발 … 하차 완료 · 3 운행 끄기: 스위치를 끔
 * 움직임 줄이기면 단계마다 대표 장면 하나 (REST)
 */
const RANGES = [[sc('list'), sc('list')], [sc('tapRow'), sc('applied')], [sc('selected'), sc('done')], [sc('list2'), sc('off')]]
const LOOPS = [false, false, true, false]
const REST = [sc('list'), sc('applied'), STILL, sc('off')]

/*
 * 크기: 휴대폰 616px (화면 592px). 1280×720 에서도 1배로 들어가게 화면을 48px 줄임 (가장 긴 장면이 화면 칸 440px 중 420px 사용).
 * 섹션(Stage)은 키우거나 줄이지 않음 (원래 크기 그대로 가운데)
 * 기울기: 마우스(정밀 포인터)만, 포인터 쪽으로 최대 ±2°, 떠나면 제자리. 뒤 빛이 조금 밝아지고 화면 유리에 옅은 반사광. 터치 · 움직임 줄이기면 없음
 * 멈춤: 따로 단추를 두지 않고 휴대폰 자체가 단추 (누르거나 Enter · Space). 마우스를 올리거나 키보드로 오면 아래에 "눌러서 멈추기", 멈춰 있으면 "멈춤 · 눌러서 다시 재생"
 * 장면이 바뀔 때마다 onBeat(0~2) 로 알려 줌 → 왼쪽 장점 줄이 지금 장면에 맞는 줄을 밝힘 (0 운임 먼저 · 1 지원 가능 · 2 큰 버튼 하나)
 */
const beatOf = (name) => (['list', 'tapRow'].includes(name) ? 0 : ['detail', 'tapApply', 'applied'].includes(name) ? 1 : 2)
const FINE = '(hover: hover) and (pointer: fine)'

const TABS = [
  ['요청 찾기', DRIVER_ICON.open], ['진행 중', DRIVER_ICON.ongoing], ['내 운송', DRIVER_ICON.history], ['정산', DRIVER_ICON.settlements], ['내 정보', DRIVER_ICON.me],
]

export default function DriverPreview({ onBeat, chapter }) {
  const ctl = chapter != null
  const ref = useRef(null)
  // 휴대폰 · 태블릿(1024px 미만)은 연출 없이 정지 화면 (움직임 줄이기와 같게)
  const desk = useDesktop()
  const reduce = useReducedMotion() || !desk
  const [inView, setInView] = useState(false)
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const tiltRef = useRef(null)
  const glareRef = useRef(null)
  const raf = useRef(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting)
        if (!e.isIntersecting) {
          // 화면을 벗어나면 처음 장면으로 (다시 들어오면 솟아오르기부터)
          setReady(false)
          setI(0)
        }
      },
      { threshold: 0.3 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // 등장 순서: 휴대폰이 아래에서 솟아오름(1.1초) → 화면이 켜짐 → 데모 시작
  useEffect(() => {
    if (reduce || !inView) return
    const t = setTimeout(() => setReady(true), 1700)
    return () => clearTimeout(t)
  }, [inView, reduce])
  const shown = reduce || inView

  const run = ready && !reduce && !paused
  useEffect(() => {
    if (!run || ctl) return
    const t = setTimeout(() => setI((v) => (v + 1) % LOOP_LEN), SCENES[i][1])
    return () => clearTimeout(t)
  }, [i, run, ctl])

  // 스크롤 이야기: 단계 구간 안에서만 재생 (단계가 바뀌면 그 구간 처음부터)
  const [cur, setCur] = useState({ c: chapter, i: 0 })
  const ci = ctl ? (cur.c === chapter ? cur.i : RANGES[chapter][0]) : 0
  useEffect(() => {
    if (!run || !ctl) return undefined
    const [a, b] = RANGES[chapter]
    if (ci >= b && !LOOPS[chapter]) return undefined
    const t = setTimeout(() => setCur({ c: chapter, i: ci >= b ? a : ci + 1 }), SCENES[ci][1])
    return () => clearTimeout(t)
  }, [run, ctl, chapter, ci])

  const k = reduce ? (ctl ? REST[chapter] : STILL) : ctl ? ci : i
  const beat = beatOf(SCENES[k][0])
  useEffect(() => { onBeat?.(beat) }, [beat, onBeat])
  const scene = SCENES[k][0]
  const at = (name) => SCENES.findIndex(([n]) => n === name)
  const past = (name) => k >= at(name)
  const screen = past('list2') ? 'list' : past('pending') ? 'ongoing' : past('detail') ? 'detail' : 'list'
  // 진행 중 카드 단계 (0~4), 마지막 하차 완료 뒤 = done
  const m = scene.match(/^(run|tap)(\d)$/)
  const step = m ? Number(m[2]) : null

  // 기울기 (포인터 위치를 한 프레임에 한 번만 반영)
  const tiltOk = (e) => !reduce && e.pointerType === 'mouse' && window.matchMedia(FINE).matches
  const onMove = (e) => {
    if (!tiltOk(e)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5))
    const y = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5))
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      if (tiltRef.current) tiltRef.current.style.transform = `rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 4).toFixed(2)}deg)`
      if (glareRef.current) glareRef.current.style.transform = `translate(${(-x * 18).toFixed(1)}%, ${(-y * 18).toFixed(1)}%)`
    })
  }
  const onEnter = (e) => { if (tiltOk(e)) setHover(true) }
  const onLeave = () => {
    cancelAnimationFrame(raf.current)
    if (tiltRef.current) tiltRef.current.style.transform = ''
    if (glareRef.current) glareRef.current.style.transform = ''
    setHover(false)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <div className="relative mx-auto w-full max-w-[460px]">
    <figure
      ref={ref}
      onPointerEnter={onEnter}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
      className="relative mx-auto w-full max-w-[340px]"
    >
      {/* 뒤쪽 빛: 휴대폰이 올라오면 같이 퍼짐 */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.35),transparent)] transition-[opacity,scale] duration-[1400ms] ease-out motion-reduce:transition-none ${shown ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}
        aria-hidden="true"
      />
      {/* 마우스를 올리면 뒤 빛이 조금 더 밝아짐 */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(129,140,248,0.2),transparent)] transition-opacity duration-500 ease-out motion-reduce:transition-none ${hover ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden="true"
      />

      {/* 옆에 떠오르는 알림 (1280px 이상): 운송을 마쳤을 때만 (선정 알림은 휴대폰 화면 안에 이미 보임) */}
      {/* 옆 알림 조각: 앱에서 실제로 일어나는 일만 (수락하면 화주에게 연락처가 보임 · 상차 완료는 화주 알림 종에 들어감) */}
      <DemoChip show={!reduce && ready && scene === 'run0'} className="-right-10 top-[18%]">
        수락하면 화주에게 내 연락처가 보여요
      </DemoChip>
      <DemoChip show={!reduce && ready && scene === 'run3'} className="-right-10 top-[46%]">
        상차 완료가 화주에게 바로 알려져요
      </DemoChip>
      <DemoChip show={!reduce && ready && scene === 'done'} className="-right-10 bottom-[26%]">
        운송을 마쳤어요
      </DemoChip>
      <DemoChip show={!reduce && ready && scene === 'off'} className="-right-10 top-[58%]">
        꺼 둬도 지원하면 운행이 같이 켜져요
      </DemoChip>

      {/* 휴대폰 틀: 아래에서 기울어진 채 솟아올라 바로 섬. 바깥 두 겹은 마우스 기울기용 (솟아오르기와 따로) */}
      <div className="relative [perspective:1000px]">
      {/* 휴대폰 = 멈춤 단추 (움직임 줄이기면 이미 멈춰 있어서 없음) */}
      {!reduce && (
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-pressed={paused}
          aria-label={paused ? '기사 앱 예시 다시 재생' : '기사 앱 예시 멈추기'}
          className={`absolute inset-0 z-50 cursor-pointer rounded-[50px] ${FOCUS} focus-visible:ring-white focus-visible:ring-offset-slate-900`}
        >
          {/* 멈춤 안내 (단추 대신): 휴대폰 머리줄 가운데 빈자리에 작은 알약. 마우스를 올리거나 키보드로 오면 보이고, 멈춰 있으면 늘 보임 */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-[50px] flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-900/90 px-3 text-[14px] font-semibold text-white shadow-[0_8px_20px_rgba(2,6,23,0.35)] transition-opacity duration-200 motion-reduce:transition-none ${paused || hover || focused ? 'opacity-100' : 'opacity-0'}`}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">{paused ? <path d="M5 3.5v9l7.5-4.5z" /> : <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" />}</svg>
            {paused ? '멈춤 · 눌러서 재생' : '눌러서 멈추기'}
          </span>
        </button>
      )}
      <div ref={tiltRef} className="transition-transform duration-300 ease-out motion-reduce:transition-none">
      <div
        className={`relative rounded-[50px] bg-slate-950 p-3 shadow-[0_40px_80px_rgba(2,6,23,0.6),0_0_0_1px_rgba(255,255,255,0.08)] transition-[translate,rotate,scale,opacity] duration-[1100ms] ease-[cubic-bezier(0.2,0.9,0.25,1.15)] motion-reduce:transition-none ${
          shown ? 'translate-y-0 rotate-0 scale-100 opacity-100' : 'translate-y-[160px] -rotate-6 scale-90 opacity-0'
        }`}
      >
        <span className="absolute -left-[3px] top-28 h-12 w-[3px] rounded-l bg-slate-800" aria-hidden="true" />
        <span className="absolute -right-[3px] top-36 h-16 w-[3px] rounded-r bg-slate-800" aria-hidden="true" />
        <div className="relative h-[592px] overflow-hidden rounded-[38px] bg-page text-neutral-900" aria-hidden="true">
          <span className="absolute left-1/2 top-2.5 z-30 h-6 w-24 -translate-x-1/2 rounded-full bg-slate-950" />
          {/* 유리 반사광 (마우스를 올렸을 때만, 기울기 반대쪽으로 흐름) */}
          <span
            ref={glareRef}
            className={`pointer-events-none absolute -inset-[30%] z-[45] bg-[radial-gradient(closest-side,rgba(255,255,255,0.1),transparent_70%)] transition-[opacity,transform] duration-300 ease-out motion-reduce:hidden ${hover ? 'opacity-100' : 'opacity-0'}`}
          />
          {/* 화면 켜짐: 검은 화면이 걷힘 */}
          <span className={`absolute inset-0 z-40 bg-slate-950 transition-opacity duration-700 motion-reduce:hidden ${shown ? 'opacity-0 delay-[900ms]' : 'opacity-100'}`} />

          {/* 머리줄 (기사 휴대폰 머리줄: 로고 · 알림 종) */}
          <div className="flex h-[88px] items-end justify-between border-b border-neutral-300 bg-white px-4 pb-2.5">
            <span className="text-[17px] font-black">화물잇다</span>
            <span className="relative grid h-9 w-9 place-items-center">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" /></svg>
              {past('selected') && !past('pending') && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" />}
            </span>
          </div>

          {/* 선정 알림 (알림 종 목록의 한 줄과 같은 제목 · 글) */}
          <div className={`absolute inset-x-3 top-[92px] z-20 border-2 border-neutral-900 bg-white p-3 shadow-lg transition-[opacity,translate] duration-300 motion-reduce:transition-none ${scene === 'selected' ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'}`}>
            <p className="text-[14px] font-bold text-neutral-600">선정됨 · 방금</p>
            <p className="mt-0.5 text-[16px] font-black">지원이 선정되었습니다</p>
            <p className="mt-0.5 text-[14px] font-semibold leading-5 text-neutral-700">[{JOB.from} → {JOB.to}]에 선정되었습니다. 배차를 확인하고 수락해 주세요.</p>
          </div>

          <div className="h-[440px] overflow-hidden px-3 pt-3">
            {screen === 'list' && <ListScreen tap={scene === 'tapRow'} switchTap={scene === 'tapSwitch'} off={scene === 'off'} />}
            {screen === 'detail' && <DetailScreen tap={scene === 'tapApply'} applied={past('applied')} />}
            {screen === 'ongoing' && <OngoingScreen scene={scene} step={step} />}
          </div>

          {/* 아래 탭바 5칸 (DriverLayout TABS): 지금 칸은 검정 글자 + 위쪽 3px 검정 막대 */}
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-5 border-t border-neutral-300 bg-white pb-5">
            {TABS.map(([t, d], n) => {
              const on = n === (screen === 'ongoing' ? 1 : 0)
              return (
                <span key={t} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[14px] tracking-tight ${on ? 'font-extrabold text-neutral-900 before:absolute before:inset-x-2 before:top-0 before:h-[3px] before:bg-neutral-900' : 'font-bold text-neutral-600'}`}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" strokeLinejoin="miter"><path d={d} /></svg>
                  {t}
                </span>
              )
            })}
          </div>
        </div>
      </div>
      </div>
      </div>
      <figcaption className="sr-only">
        기사 앱 예시: 요청 찾기에서 요청에 지원하고, 화주가 선정하면 진행 중에서 배차를 수락한 뒤, 출발 · 상차지 도착 · 상차 완료 · 하차지 도착 · 하차 완료를 큰 버튼으로 처리하는 모습, 쉬는 날 운행 스위치를 끄는 모습. 금액은 요금 공식으로 계산한 값입니다.
      </figcaption>
    </figure>

    </div>
  )
}

/** 요청 찾기 (OpenRequestListPage 휴대폰 모양: 제목 + 운행 스위치 / 거르기 줄 / 줄 목록) */
function ListScreen({ tap, switchTap = false, off = false }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[22px] font-black leading-7">요청 찾기</p>
        {/* 운행 스위치 (DriveSwitch 와 같은 글자 · 색): 켬 = 초록, 끔 = 회색 */}
        <span className={`relative inline-flex items-center gap-2 text-[15px] ${off ? 'font-bold text-neutral-700' : 'font-black text-emerald-700'}`}>
          {off ? '운행 끔' : '운행 켬'}
          <span className={`relative h-7 w-11 ${off ? 'bg-neutral-500' : 'bg-emerald-600'}`}>
            <span className={`absolute top-1 h-5 w-5 bg-white ${off ? 'left-1' : 'left-[22px]'}`} />
            {switchTap && <Tap />}
          </span>
        </span>
      </div>
      <div className="-mx-3 mt-2 flex items-center gap-2 border-b-2 border-neutral-900 bg-white px-3 py-2 text-[15px] font-bold">
        <span className="h-4 w-4 border-2 border-neutral-900" />차량 조건에 맞는 것만
        <span className="ml-auto font-black tabular-nums">3건</span>
      </div>
      <div className="-mx-3 bg-white">
        {JOBS.map((j, n) => (
          <div key={j.from} className={`relative px-3 py-2.5 ${n === 0 && tap ? 'bg-blue-50' : n % 2 ? 'bg-neutral-100' : 'bg-white'}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2">
              <div className="min-w-0 space-y-1 text-[16px] font-black leading-[22px]">
                <p className="flex items-center gap-1.5"><Pin kind="up" size="stacked" /><span className="truncate">{j.from}</span></p>
                <p className="flex items-center gap-1.5"><Pin kind="down" size="stacked" /><span className="truncate">{j.to}</span></p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-[20px] font-black leading-none text-neutral-900">{won(j.fee)}</p>
                <p className="mt-1.5 text-[14px] font-bold text-neutral-900">km당 {num(perKm(j.fee, j.km))}원</p>
              </div>
            </div>
            <p className="mt-1.5 border-l-2 border-neutral-400 pl-2 text-[14px] font-bold leading-5 tabular-nums text-neutral-700">{(({ pickup, due, km }) => [pickup, due, km].join(' · '))(whenParts({ pickupAt: j.pickupAt, deliveryDueAt: j.dueAt, distanceKm: j.km }))}</p>
            {j.noCar && <p className="mt-1 text-[14px] font-bold text-neutral-600">맞는 차 없음</p>}
            {n === 0 && tap && <Tap />}
          </div>
        ))}
      </div>
    </div>
  )
}

/** 요청 상세 (OpenRequestDetailPage: 화주 · 번호 / 경로 / 상태 네모 · km / 운송비 / 내 차 / 주 버튼) */
function DetailScreen({ tap, applied }) {
  return (
    <div>
      <p className="text-[14px] font-bold tabular-nums text-neutral-600">이화물산 · 요청번호 1024</p>
      <div className="mt-1 space-y-1 text-[20px] font-black leading-7">
        <p className="flex items-center gap-2"><Pin kind="up" size="title" />{JOB.from}</p>
        <p className="flex items-center gap-2"><Pin kind="down" size="title" />{JOB.to}</p>
      </div>
      <p className="mt-2 flex items-center gap-2.5">
        <StatusBox tone="wait">배차 대기</StatusBox>
        <span className="text-[16px] font-extrabold tabular-nums text-neutral-700">{JOB.km}km · {driveTime(JOB.km)}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 border-y border-neutral-900 text-[14px] tabular-nums">
        <p className="py-2 pr-2"><span className="block font-bold text-neutral-600">상차 예정</span><b className="text-[16px] font-black">{dayTime(JOB.pickupAt)}</b></p>
        <p className="border-l border-neutral-900 py-2 pl-2"><span className="block font-bold text-neutral-600">하차 기한</span><b className="text-[16px] font-black">{dayTime(JOB.dueAt)}</b></p>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-[15px] font-bold text-neutral-600">운송비</span>
        <span className="text-[26px] font-black tabular-nums text-neutral-900">{won(JOB.fee)}</span>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[15px] font-bold text-neutral-900">
        <span className="text-green-700"><IconCheckSmall /></span>내 차
        <span className="border border-neutral-900 px-1 text-[14px] font-black tabular-nums">{PLATE}</span>지원 가능
      </p>
      {applied ? (
        <p className="mt-3 border-l-4 border-neutral-900 bg-neutral-100 px-3 py-3 text-[16px] font-bold">지원했어요 · 화주가 검토 중이에요</p>
      ) : (
        <span className={`relative mt-3 grid h-14 place-items-center overflow-hidden bg-neutral-900 text-[20px] font-black text-white transition-transform duration-200 motion-reduce:transition-none ${tap ? 'scale-[0.98]' : ''}`}>
          이 요청에 지원하기{tap && <Tap />}
        </span>
      )}
    </div>
  )
}

/** 진행 중: 수락 대기 줄 → 운행 카드 (RunCard · ActionPanel 모양, 글자는 trip.js) → 끝나면 빈 안내 */
function OngoingScreen({ scene, step }) {
  const head = <p className="text-[22px] font-black leading-7">진행 중</p>
  if (scene === 'pending' || scene === 'tapAccept') {
    return (
      <div>
        {head}
        <p className="mt-3 text-[18px] font-black">수락 대기 <span className="text-[15px] font-extrabold text-neutral-600">1건</span></p>
        <div className="-mx-3 mt-2 border-y border-neutral-900 bg-white px-3 py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2">
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-neutral-600">지원 선정 · 이화물산 · 방금 배차</p>
              <div className="mt-1 space-y-1 text-[16px] font-black leading-[22px]">
                <p className="flex items-center gap-1.5"><Pin kind="up" size="stacked" />{JOB.from}</p>
                <p className="flex items-center gap-1.5"><Pin kind="down" size="stacked" />{JOB.to}</p>
              </div>
            </div>
            <p className="text-[20px] font-black tabular-nums text-neutral-900">{won(JOB.fee)}</p>
          </div>
          <p className="mt-1.5 text-[15px] font-extrabold tabular-nums">상차 {dayTime(JOB.pickupAt)}</p>
          <p className="text-[15px] font-bold tabular-nums">{untilText(T(9, 35))}까지 응답</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 text-[16px] font-extrabold">
            <span className="grid h-12 place-items-center border-2 border-neutral-900 bg-white">거절</span>
            <span className={`relative grid h-12 place-items-center overflow-hidden bg-neutral-900 text-white transition-transform duration-200 motion-reduce:transition-none ${scene === 'tapAccept' ? 'scale-[0.97]' : ''}`}>
              배차 수락{scene === 'tapAccept' && <Tap />}
            </span>
          </div>
        </div>
      </div>
    )
  }
  if (scene === 'done') {
    return (
      <div>
        {head}
        <div className="mt-5 border-2 border-neutral-900 bg-white px-4 py-6 text-center">
          <p className="text-[18px] font-black">진행 중인 운송이 없어요</p>
          <p className="mt-1 text-[15px] font-bold text-neutral-600">요청 찾기에서 지원할 요청을 골라 보세요.</p>
        </div>
      </div>
    )
  }
  const { d, visits } = RUN[step]
  const tg = targetOf(d, visits)
  const steps = stepsOf(d, visits, tg)
  const tapping = scene.startsWith('tap')
  const final = tg.arrived && isFinal(d, tg.visit)
  return (
    <div>
      {head}
      <div className="-mx-3 mt-3 border-y border-neutral-900 bg-white">
        <div className="flex min-h-11 items-center justify-between gap-2 bg-neutral-800 px-3 text-[15px] font-bold text-white">
          <span className="truncate">{d.companyName} · 운송번호 {d.shipmentId}</span>
          <span className="shrink-0 border border-white/70 px-1 text-[14px] tabular-nums">{d.plateNumber}</span>
        </div>
        <div className="px-3 pb-3 pt-3">
          <p className="text-[20px] font-black leading-7">{headlineOf(tg)}</p>
          <p className="mt-1 text-[16px] font-extrabold text-neutral-700">지금: <b className="font-black text-blue-700">{phaseOf(d, tg)}</b></p>
          {tg.arrived && tg.role === 'DELIVERY' && (
            <div className="mt-2">
              <p className="text-[15px] font-extrabold">인수자 이름 <span className="text-red-700">*</span></p>
              <p className="mt-1 flex h-11 items-center border-2 border-neutral-900 px-2.5 text-[16px] font-bold">홍길동</p>
            </div>
          )}
          {final && <p className="mt-2 text-[15px] font-extrabold leading-5 text-neutral-800">누르면 진행 중에서 빠지고 되돌릴 수 없어요.</p>}
          <span className={`relative mt-2.5 grid h-14 place-items-center overflow-hidden bg-neutral-900 text-[20px] font-black text-white transition-transform duration-200 motion-reduce:transition-none ${tapping ? 'scale-[0.98]' : ''}`}>
            {bigLabel(d, tg)}{tapping && <Tap />}
          </span>
          <p className="mt-3 border-t border-neutral-300 pt-2 text-[14px] font-bold leading-6 text-neutral-700">
            {steps.map((s, n) => (
              <span key={n}>
                {n > 0 && <span className="mx-1 text-neutral-500">→</span>}
                <span className={`whitespace-nowrap tabular-nums ${s.kind === 'cur' ? 'font-black text-blue-700' : s.kind === 'todo' ? 'text-neutral-500' : ''}`}>{s.text}</span>
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  )
}

/** 손가락 누르는 원 */
function Tap() {
  return <span className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 animate-[demo-tap_650ms_ease-out_both] rounded-full bg-white/40 motion-reduce:hidden" />
}

/** 휴대폰 옆에 떠오르는 알림 조각 (1280px 이상에서만) */
function DemoChip({ show, className = '', children }) {
  return (
    <div
      className={`absolute z-20 hidden items-center gap-2.5 whitespace-nowrap rounded-2xl bg-white px-4 py-3 text-[14px] font-semibold text-slate-900 shadow-[0_18px_40px_rgba(2,6,23,0.35)] transition-[opacity,translate,scale] duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1.2)] motion-reduce:transition-none xl:flex ${className} ${
        show ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-90 opacity-0'
      }`}
      aria-hidden="true"
    >
      <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-white">
        <IconCheckSmall />
      </span>
      {children}
    </div>
  )
}

