import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { areaShort, driveTime, num, toMs } from '../../utils/format'
import { CARD } from '../company/office'
import { StatusChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'
import { arriveOf, nowText, shortMs, stepsOf } from '../company/detail/detailText'
import { CTA, EYEBROW, H2, stepTop, useDesktop, useInView, useScrollStep } from '../../pages/main/shared'
import { scrollToSmooth } from '../../pages/main/smoothScroll'
import Stage from '../../pages/main/Stage'
import { TimesCard } from '../company/detail/InfoCards'
import ProgressMap from './ProgressMap'
import { Laptop } from './DeviceIntro'

/*
 * 메인 "이용 방법" 섹션 (#how): 토스식 스크롤 이야기. 왼쪽 단계 네 개 · 오른쪽 화주 요청 상세 화면(노트북).
 * PC: 섹션이 네 화면 길이, 안쪽 한 화면이 붙어 있는 동안 스크롤한 만큼 단계가 바뀜 (Stage steps · useScrollStep).
 *   단계마다 오른쪽 화면이 그 단계 장면들을 차례로 보여 주고 마지막 장면에서 멈춤 (멈춤 단추 없이 스크롤이 곧 진행).
 *   노트북은 섹션에 들어올 때 아래에서 올라와 자리 잡음. 오른쪽 칸이 좁으면 노트북을 통째로 줄임 (useFit).
 * 휴대폰 · 태블릿: 단계 글을 모두 펼치고 그 아래 완료 장면 하나. 움직임 줄이기: 단계마다 마지막 장면만.
 * 화면 글자는 실제 화면이 쓰는 detailText 의 nowText · stepsOf 로 만든다 → 앱 문구와 어긋나지 않음.
 * 왼쪽 아이콘 줄 = 화주 사이드바 윗부분 (운송 요청하기 · 알림 종 · 홈 · 전체 요청 · 정기 배송 · 내 정보).
 * 운송 경로 그림(ProgressMap): 앱에 위치 기능은 없어서 "단계에 맞춘 예시 그림", 트럭은 단계마다 정한 자리로만 감.
 * 알림 종: 화주가 실제로 받는 알림(백엔드 AssignmentDecisionServiceImpl · TripServiceImpl 의 제목)만.
 * 숫자 · 이름 · 번호는 예시 (화면에 "예시 화면"이라고 표시).
 */

// 오늘 날짜의 시각 (서버와 같은 "YYYY-MM-DDTHH:MM:00" 한국 시간 문자열) · 그 밀리초
const D0 = new Date()
const pad = (n) => String(n).padStart(2, '0')
const T = (h, m) => `${D0.getFullYear()}-${pad(D0.getMonth() + 1)}-${pad(D0.getDate())}T${pad(h)}:${pad(m)}:00`
const M = (h, m) => toMs(T(h, m))

const SHIP = {
  shipmentId: 1024, tripType: 'ONE_WAY', distanceKm: 35, requiredVehicleType: 'CARGO', requiredTonnage: 1,
  requestedAt: T(8, 10), pickupAt: T(13, 0), deliveryDueAt: T(16, 0),
  pickupSido: '경기도', pickupSigungu: '이천시', deliverySido: '서울특별시', deliverySigungu: '강남구',
}
const DRIVER = { driverName: '김민수', plateNumber: '경기12바3456', vehicleType: 'CARGO', tonnage: 1, driverPhone: '010-1234-5678', assignedAt: T(9, 5), acceptDeadline: T(9, 35) }
const A1 = { ...DRIVER, status: 'ACCEPTED', acceptedAt: T(9, 12) }
const A2 = { ...A1, status: 'DEPARTED', departedAt: T(11, 40) }
const A3 = { ...A2, status: 'PICKED_UP', pickedUpAt: T(13, 5) }
const A4 = { ...A3, status: 'DELIVERED', deliveredAt: T(13, 58) }

// 장면: 배차 대기 → 수락 대기 → 배차됨(출발 전) → 상차지로 가는 중 → 운송 중 → 하차 완료 → 완료
// note = 그 순간 화주 알림 종에 들어오는 알림 제목 (백엔드 notificationService.send 제목 그대로)
const PHASES = [
  { data: { ...SHIP, status: 'REQUESTED', assignment: null }, now: M(8, 40) },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: { ...DRIVER, status: 'PENDING' } }, now: M(9, 8) },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: A1 }, now: M(9, 15), note: '기사님이 배차를 수락했습니다' },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: A2 }, now: M(11, 45), note: '기사님이 출발했습니다' },
  { data: { ...SHIP, status: 'PICKED_UP', assignment: A3 }, now: M(13, 10), note: '상차가 완료되었습니다' },
  { data: { ...SHIP, status: 'DELIVERED', assignment: A4 }, now: M(14, 2), note: '하차가 완료되었습니다' },
  { data: { ...SHIP, status: 'COMPLETED', assignment: { ...A4, status: 'COMPLETED', endedAt: T(14, 20) } }, now: M(14, 25) },
]
const LAST = PHASES.length - 1
const notesUpTo = (k) => PHASES.slice(0, k + 1).filter((p) => p.note).length

// 화주 사이드바 윗부분 아이콘 (CompanyLayout 메뉴와 같은 이름 · 순서)
const ICON = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10',
  list: 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01',
  recurring: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
  me: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  bell: 'M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4',
}
const RAIL = [
  { label: '홈', icon: ICON.home },
  { label: '전체 요청', icon: ICON.list, on: true },
  { label: '정기 배송', icon: ICON.recurring },
  { label: '내 정보', icon: ICON.me },
]

const SR = { done: '끝남', cur: '지금', todo: '아직' }

// 왼쪽 단계 (글은 이전 이용 방법 영상과 같은 문구) · 그 단계 동안 오른쪽 화면이 차례로 보여 줄 장면(PHASES 번호)
const STORY = [
  { short: '화물 등록', t: '화물을 등록하면', d: '주소 · 화물 · 일정을 넣으면 요금이 바로 나오고, 요청은 모든 기사님의 요청 찾기에 올라가요.', phases: [0] },
  { short: '기사 선정과 수락', t: '지원한 기사님 중에서\n골라 맡겨요', d: '차종과 톤수에 맞는 차가 있는 기사님만 지원할 수 있어요. 고른 기사님이 수락하면 배차가 확정되고, 우리 회사 기사님에게 바로 맡길 수도 있어요.', phases: [1, 2] },
  { short: '운송 중 확인', t: '어느 단계인지\n화면에서 바로 봐요', d: '기사님이 출발 · 상차 · 하차를 누르면 시각과 함께 화주 화면에 남아요. 화면은 30초마다 저절로 확인해요.', phases: [3, 4] },
  { short: '하차와 완료 확인', t: '하차가 끝나면\n완료 확인으로 마무리해요', d: '기사님이 하차를 마치면 화주가 완료 확인을 눌러 운송을 끝내요. 운송 기록과 요금은 그대로 남아요.', phases: [5, 6] },
]
const HOLD_MS = 1600 // 한 단계 안에서 다음 장면으로 넘어가는 간격
const BASE_W = 1120 // 노트북 원래 폭. 오른쪽 칸이 좁으면 통째로 줄여서 넣음 (글자 배치가 깨지지 않게)

/** 안쪽을 BASE_W 폭으로 그린 뒤 바깥 칸 폭 · 화면 높이에 맞춰 통째로 줄임. 바깥 높이는 줄인 높이로 */
function useFit(outer, inner) {
  const [fit, setFit] = useState({ s: 1, h: 0 })
  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return undefined
    const read = () => {
      const h = i.offsetHeight
      const s = Math.min(1, o.clientWidth / BASE_W, h ? (window.innerHeight - 140) / h : 1)
      setFit({ s, h: h * s })
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(o)
    ro.observe(i)
    window.addEventListener('resize', read)
    return () => { ro.disconnect(); window.removeEventListener('resize', read) }
  }, [outer, inner])
  return fit
}

export default function ProgressPreview() {
  const secRef = useRef(null)
  const reduce = useReducedMotion()
  const desk = useDesktop()
  const step = useScrollStep(secRef, STORY.length, desk)
  const seen = useInView(secRef, { threshold: 0.05, once: true })
  const outerRef = useRef(null)
  const innerRef = useRef(null)
  const fit = useFit(outerRef, innerRef)

  // 단계 안 장면: 단계가 바뀌면 첫 장면부터, HOLD_MS 마다 다음 장면 (마지막 장면에서 멈춤). 움직임 줄이기면 단계의 마지막 장면
  const [at, setAt] = useState({ step: 0, sub: 0 })
  const sub = at.step === step ? at.sub : 0
  const phases = STORY[step].phases
  useEffect(() => {
    if (reduce || !desk || sub >= phases.length - 1) return undefined
    const t = setTimeout(() => setAt({ step, sub: sub + 1 }), HOLD_MS)
    return () => clearTimeout(t)
  }, [reduce, desk, step, sub, phases.length])

  const k = !desk ? LAST : reduce ? phases[phases.length - 1] : phases[sub]
  const { data, now, note } = PHASES[k]
  const count = notesUpTo(k)
  const go = (n) => { if (secRef.current) scrollToSmooth(stepTop(secRef.current, n)) }

  const head = (
    <>
      <p className={EYEBROW}>이용 방법</p>
      <h2 className={`${H2} mt-2`}>
        요청부터 도착까지,
        <br />
        이렇게 움직여요
      </h2>
    </>
  )

  // 휴대폰 · 태블릿: 단계 네 개를 모두 펼쳐 두고, 그 아래 완료 장면 (단계 세로 줄 + 운송 경로)
  if (!desk) {
    return (
      <Stage id="how" sectionRef={secRef} className="bg-gradient-to-b from-white via-indigo-50 to-white">
        {head}
        <ol className="mt-6 grid gap-5">
          {STORY.map((s, n) => (
            <li key={s.short}>
              <p className="text-[15px] font-semibold tabular-nums text-indigo-700">{String(n + 1).padStart(2, '0')} · {s.short}</p>
              <p className="mt-1 whitespace-pre-line text-[20px] font-bold leading-7 text-slate-900">{s.t}</p>
              <p className="mt-1 text-[16px] leading-6 text-slate-600">{s.d}</p>
            </li>
          ))}
        </ol>
        <p className="sr-only">화주 요청 상세 예시: 요청 등록부터 완료 확인까지 단계마다 시각이 남는 모습. 이름과 번호는 예시예요.</p>
        <div className="mt-6 grid gap-3" aria-hidden="true">
          <MobileSteps data={data} now={now} />
          <ProgressMap data={data} reduce driver={DRIVER} />
        </div>
        <Link to="/signup?role=COMPANY" className={`${CTA} mt-6`}>화주로 시작하기</Link>
      </Stage>
    )
  }

  const win = (
    <div className="flex h-[520px] flex-col overflow-hidden bg-white">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-200 pl-4 pr-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate text-[14px] font-medium text-slate-600">요청 상세 · 예시 화면</span>
        <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[14px] font-semibold text-slate-600">로그인 후 화면</span>
      </div>
      <div className="relative flex min-h-0 flex-1 bg-page">
        <OfficeRail count={count} note={!reduce && note ? { k, title: note } : null} />
        <div className="min-w-0 flex-1 p-4">
          <DetailTop data={data} now={now} />
          {/* 왼쪽(지금 · 시각)과 오른쪽(운송 경로) 높이를 맞춤: 오른쪽 카드가 칸 높이만큼 늘고 지도가 채움 */}
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_320px] items-stretch gap-4">
            <div className="grid content-start gap-3">
              <NowBox data={data} now={now} />
              {/* ② 시각 3칸: 요청 상세의 TimesCard 그대로 */}
              <TimesCard data={data} now={now} arriveMs={arriveOf(data)} late={false} delay={0} />
            </div>
            <ProgressMap data={data} reduce={reduce} driver={DRIVER} />
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <Stage id="how" steps={STORY.length} sectionRef={secRef} className="bg-gradient-to-b from-white via-indigo-50 to-white">
      <div className="grid grid-cols-[minmax(0,0.42fr)_minmax(0,1fr)] items-center gap-12 xl:gap-16">
        {/* 단계마다 설명 길이가 달라도 글 덩어리가 위아래로 들썩이지 않게 높이를 넉넉히 고정 (위에서부터 쌓고 시작하기 단추는 바닥) */}
        <div className="flex min-h-[620px] flex-col">
          {head}
          {/* 단계 목록: 지금 단계만 펼쳐짐 (스크롤 위치로 바뀜). 누르면 그 단계 자리로 스크롤 */}
          <ol className="mt-8 grid gap-1">
            {STORY.map((s, n) => {
              const on = n === step
              return (
                <li key={s.short}>
                  <button
                    type="button"
                    onClick={() => go(n)}
                    aria-current={on ? 'step' : undefined}
                    className={`relative block w-full rounded-xl py-2.5 pl-5 pr-2 text-left ${FOCUS}`}
                  >
                    <span aria-hidden="true" className="absolute inset-y-2.5 left-0 w-[3px] overflow-hidden rounded-full bg-slate-200">
                      <span className={`block h-full w-full origin-top rounded-full bg-indigo-600 transition-transform duration-500 ease-out motion-reduce:transition-none ${on ? 'scale-y-100' : 'scale-y-0'}`} />
                    </span>
                    <span className={`block text-[16px] font-semibold tabular-nums transition-colors duration-300 motion-reduce:transition-none ${on ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'}`}>
                      {String(n + 1).padStart(2, '0')} · {s.short}
                    </span>
                    <span className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out motion-reduce:transition-none ${on ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                      <span className="overflow-hidden">
                        <span className="mt-1.5 block whitespace-pre-line text-[24px] font-bold leading-8 text-slate-900">{s.t}</span>
                        <span className="mt-2 block text-[16px] leading-6 text-slate-600">{s.d}</span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="mt-auto pt-8">
            <Link to="/signup?role=COMPANY" className={CTA}>화주로 시작하기</Link>
          </div>
        </div>

        {/* 오른쪽: 화주 요청 상세 화면(노트북). 섹션에 들어오면 아래에서 올라와 자리 잡고, 단계마다 화면이 바뀜 */}
        <div>
          <p className="sr-only" aria-live="polite">
            {`예시 화면 ${step + 1}단계: ${STORY[step].short}. 이름과 번호는 예시예요.`}
          </p>
          <div ref={outerRef} aria-hidden="true" style={{ height: fit.h || undefined }}>
            <div
              className="transition-[translate,opacity] duration-[1100ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
              style={{ translate: seen || reduce ? '0 0' : '0 140px', opacity: seen || reduce ? 1 : 0 }}
            >
              <div ref={innerRef} style={{ width: BASE_W, transform: `scale(${fit.s})`, transformOrigin: 'top left' }}>
                <Laptop shown open power="on">{win}</Laptop>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Stage>
  )
}

/** 휴대폰 · 태블릿: 단계 세로 줄 (이름 · 시각). 요청 상세 단계 줄과 같은 글자 (stepsOf) */
function MobileSteps({ data, now }) {
  const arriveMs = arriveOf(data)
  const t = nowText(data, now, arriveMs, null)
  const { steps } = stepsOf(data, now, arriveMs, null)
  return (
    <div className={`${CARD} px-5 py-4`}>
      <p className="text-[18px] font-bold leading-7 text-gray-900">{t.head}</p>
      <p className="text-[15px] leading-[22px] text-gray-600">{t.sub}</p>
      <ol className="mt-4">
        {steps.map((s, n) => (
          <li key={s.label} className="relative flex items-center justify-between gap-3 pb-3 pl-7 last:pb-0">
            {n < steps.length - 1 && <span className="absolute left-[5px] top-3 h-full w-0.5 bg-indigo-700" />}
            <i className="absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-indigo-700 bg-indigo-700" />
            <b className="text-[15px] font-semibold text-gray-900">{s.label}</b>
            <span className="text-[15px] tabular-nums text-gray-700">{s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** 화주 사이드바 윗부분 (그림, lg 이상): 운송 요청하기 · 알림 종(안 읽은 수) · 메뉴 아이콘. 알림이 들어오면 종 옆에 목록 한 줄이 잠깐 보임 */
function OfficeRail({ count, note }) {
  return (
    <div className="relative hidden w-16 shrink-0 flex-col items-center gap-1.5 border-r border-gray-200 bg-white py-3 lg:flex">
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-indigo-700 text-white">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span className="relative grid h-10 w-10 place-items-center text-gray-700">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON.bell} /></svg>
        {count > 0 && (
          <span key={count} className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[14px] font-bold leading-none tabular-nums text-white ring-2 ring-white motion-safe:animate-[co-pop_240ms_var(--co-eo)_both]">
            {count}
          </span>
        )}
      </span>
      <span className="my-1 h-px w-8 bg-gray-200" />
      {RAIL.map((m) => (
        <span key={m.label} className={`relative grid h-10 w-10 place-items-center rounded-lg ${m.on ? 'bg-gray-100 text-gray-900' : 'text-gray-500'}`}>
          {m.on && <span className="absolute -left-3 top-2 h-6 w-[3px] rounded-r bg-indigo-700" />}
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={m.icon} /></svg>
        </span>
      ))}

      {/* 종 목록의 한 줄 (알림 종류 · 방금 / 제목). 장면마다 한 번 나타났다 사라짐 */}
      {note && (
        <div key={note.k} className="ln-peek absolute left-[60px] top-[52px] z-20 w-[248px] rounded-lg bg-white px-3.5 py-2.5 text-left shadow-[0_12px_32px_rgba(15,23,42,0.14)] ring-1 ring-slate-200">
          <p className="flex items-center gap-1.5 text-[14px] text-slate-600"><span className="h-2 w-2 rounded-full bg-indigo-600" />운송 상태 변경 · 방금</p>
          <p className="mt-0.5 text-[15px] font-bold leading-5 text-slate-900">{note.title}</p>
        </div>
      )}
    </div>
  )
}

/** 요청 상세 머리 (DetailHeader 와 같은 줄: 이름 + 상태 / 경로 · km · 운행 시간 / 요청 번호 · 등록) */
function DetailTop({ data, now }) {
  const pending = data.status === 'ASSIGNED' && data.assignment?.status === 'PENDING'
  return (
    <div>
      <p className="text-[14px] font-semibold text-gray-600">‹ 요청 목록</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[21px] font-bold leading-8 text-gray-900 sm:text-[22px]">
        {areaShort(data.pickupSido, data.pickupSigungu)} → {areaShort(data.deliverySido, data.deliverySigungu)}
        <StatusChip key={`${data.status}-${pending}`} status={data.status} pending={pending} pop />
      </p>
      <p className="text-[14px] leading-5 tabular-nums text-gray-600">
        {num(data.distanceKm, 'km')} · {driveTime(data.distanceKm)} · 요청 {data.shipmentId} · {shortMs(toMs(data.requestedAt), now)} 등록
      </p>
    </div>
  )
}

/** 지난 단계 시각: 글자가 하나씩 찍힘 (움직임 줄이기면 바로) */
function Typed({ text }) {
  return (
    <>
      {[...text].map((c, n) => (
        <span key={n} className="motion-safe:animate-[ln-type_220ms_ease-out_both]" style={{ animationDelay: `${180 + n * 30}ms` }}>{c}</span>
      ))}
    </>
  )
}

/** 단계 줄 위 작은 트럭 (몇 번째 단계인지 나타내는 그림) */
function StepTruck() {
  return (
    <svg viewBox="0 0 28 16" width="28" height="16" aria-hidden="true">
      <rect x="1" y="2" width="16" height="9" rx="1.5" className="fill-indigo-700" />
      <path d="M18 5h4.5l3.5 3.5V11h-8z" className="fill-indigo-900" />
      <rect x="20" y="6" width="3" height="2.5" rx=".5" className="fill-indigo-100" />
      <circle cx="6" cy="12.5" r="2.4" className="fill-slate-900 stroke-white" strokeWidth="1.2" />
      <circle cx="21.5" cy="12.5" r="2.4" className="fill-slate-900 stroke-white" strokeWidth="1.2" />
    </svg>
  )
}

/** ① 지금 (NowCard 와 같은 글자 · 모양, 새로고침 단추 대신 글자만) */
function NowBox({ data, now }) {
  const arriveMs = arriveOf(data)
  const t = nowText(data, now, arriveMs, null)
  const { steps, done, cur } = stepsOf(data, now, arriveMs, null)
  const last = steps.length - 1
  const at = cur >= 0 ? cur : Math.min(done, steps.length) - 1
  const active = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED'].includes(data.status)
  return (
    <div className={CARD}>
      <div key={t.head} className="px-5 pt-4 motion-safe:animate-[co-swap_280ms_var(--co-eo)_both]">
        <p className="text-[19px] font-bold leading-7 text-gray-900">
          {t.head}<span className="text-[15px] font-medium text-gray-600">{t.extra}</span>
        </p>
        <p className="text-[15px] leading-[22px] text-gray-600">{t.sub}</p>
      </div>
      {t.warn && <p className="mt-3 bg-red-50 px-5 py-2 text-[15px] font-semibold leading-[22px] text-red-700">{t.warn}</p>}
      <ol className="relative grid grid-cols-6 px-5 pb-3.5 pt-8">
        {/* 지금 단계 위로 굴러가는 트럭 (칸 하나 폭, 칸 수만큼 옆으로) */}
        <span className="pointer-events-none absolute inset-x-5 top-2.5 h-4">
          <span
            className="block h-4 w-1/6 transition-transform duration-700 ease-out motion-reduce:transition-none"
            style={{ transform: `translateX(${Math.max(0, at) * 100}%)` }}
          >
            <span className="-ml-2 block w-7"><StepTruck /></span>
          </span>
        </span>
        {steps.map((s, n) => {
          const lineEnd = n === last ? 'right-auto w-1.5' : 'right-0'
          return (
            <li key={s.label} className="relative min-w-0 pr-2 pt-[22px]">
              <span className={`absolute top-[5px] h-0.5 overflow-hidden bg-gray-200 ${n === 0 ? 'left-1.5' : 'left-0'} ${lineEnd}`}>
                <span className={`block h-full w-full origin-left bg-indigo-700 transition-transform duration-500 ease-out motion-reduce:transition-none ${s.state === 'done' ? 'scale-x-100' : 'scale-x-0'}`} />
              </span>
              <i
                key={s.state}
                className={`absolute left-0 rounded-full motion-safe:animate-[co-pop_240ms_var(--co-eo)_both] ${s.state === 'cur' ? '-top-px h-3.5 w-3.5 border-[3px] border-indigo-700 bg-white' : s.state === 'done' ? 'top-0 h-3 w-3 border-2 border-indigo-700 bg-indigo-700' : 'top-0 h-3 w-3 border-2 border-gray-300 bg-white'}`}
              />
              <b className={`block text-[14px] font-semibold leading-5 ${s.state === 'cur' ? 'text-indigo-700' : s.state === 'done' ? 'text-gray-900' : 'text-gray-600'}`}>
                {s.label}<span className="sr-only"> {SR[s.state]}</span>
              </b>
              <span key={`${s.state}-${s.text}`} className={`block h-5 truncate text-[14px] leading-5 tabular-nums ${s.state === 'cur' ? 'font-semibold text-indigo-700' : s.state === 'done' ? 'text-gray-700' : 'text-gray-600'}`}>
                {s.state === 'done' && s.text ? <Typed text={s.text} /> : s.text || ' '}
              </span>
            </li>
          )
        })}
      </ol>
      {active && (
        <p className="border-t border-gray-100 px-5 py-2 text-[14px] leading-5 tabular-nums text-gray-600">
          <span key={now} className="inline-block motion-safe:animate-[co-swap_280ms_var(--co-eo)_both]">{hhmm(now)} 확인</span> · 30초마다 자동
        </p>
      )}
    </div>
  )
}
