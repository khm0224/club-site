import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { ASSIGNMENT_STATUS, areaShort, driveTime, num, toMs } from '../../utils/format'
import { CARD, STATUS_TONE } from '../company/office'
import { PlateChip, StatusChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'
import { arriveOf, nowText, shortMs, stepsOf } from '../company/detail/detailText'
import { H2, LEAD, useInView } from '../../pages/main/shared'
import Stage from '../../pages/main/Stage'
import { TimesCard } from '../company/detail/InfoCards'
import ProgressRoad from './ProgressRoad'

/*
 * 메인 "진행 상황" 섹션 (#progress): 로그인 후 화주 요청 상세 윗부분(머리 · ① 지금 · 배차 기사)을 미리 보여 주는 예시.
 * 제목 · 설명 · 단계 · 시각 글자는 실제 화면이 쓰는 detailText 의 nowText · stepsOf 로 만든다 → 앱 문구와 어긋나지 않음.
 * 왼쪽은 화주 사이드바의 윗부분만 아이콘 줄로 (운송 요청하기 · 알림 종 · 홈 · 전체 요청 · 정기 배송 · 내 정보).
 * 위치(지도) 기능은 앱에 없어서 보여 주지 않음. 단계 줄 위 작은 트럭은 "몇 번째 단계인지"를 나타내는 그림일 뿐 위치가 아님.
 * 화면에 처음 들어오면 배차 대기 → 완료까지 한 번 재생하고(단계당 2.6초) 완료에서 쉼. 끝나면 "다시 보기". 움직임 줄이기면 완료 장면.
 * 멈춤: 단추 대신 예시 창 자체를 누르면 멈춤 · 재생 (마우스를 올리거나 키보드로 오면 "눌러서 멈추기", 멈춰 있으면 "멈춤 · 눌러서 재생").
 * 섹션 아래 띠: 같은 박자로 도로 위 정류장 · 화물차가 바뀜 (ProgressRoad, 지도 아님).
 * 알림 종: 화주가 실제로 받는 알림(백엔드 AssignmentDecisionServiceImpl · TripServiceImpl 의 제목)만, 종 목록 한 줄 모양으로.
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
const PHASE_MS = 2600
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

export default function ProgressPreview() {
  const boxRef = useRef(null)
  const reduce = useReducedMotion()
  const seen = useInView(boxRef, { threshold: 0.45, once: true })
  const [paused, setPaused] = useState(false)
  const [i, setI] = useState(0)

  const playing = !reduce && seen && i < LAST
  useEffect(() => {
    if (!playing || paused) return undefined
    const t = setTimeout(() => setI((v) => Math.min(v + 1, LAST)), i === 0 ? 900 : PHASE_MS)
    return () => clearTimeout(t)
  }, [i, playing, paused])

  const k = reduce ? LAST : i
  const { data, now, note } = PHASES[k]
  const count = notesUpTo(k)

  return (
    <Stage id="progress" tight className="bg-page" after={<ProgressRoad k={k} reduce={reduce} />}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-12">
          <h2 className={H2}>맡긴 뒤에도 어느 단계인지 보여요</h2>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3 lg:justify-end">
            {/* 30초마다 다시 확인한다는 말은 예시 창 단계 줄 아래 "· 30초마다 자동"에 있음 */}
            <p className={LEAD}>
              기사님이 누른 출발, 상차, 하차가 <strong className="font-semibold text-slate-900">시각과 함께</strong> 남아요.
            </p>
            <Link to="/signup?role=COMPANY" className={`inline-flex h-11 shrink-0 items-center rounded-xl bg-slate-900 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none ${FOCUS}`}>
              화주로 시작하기
            </Link>
          </div>
        </div>

        {/* 예시 화면 창 (그림이라 낭독기에는 아래 한 줄 설명만). PC 에서는 가장 긴 장면에 맞춘 고정 높이 (장면이 바뀌어도 창 크기가 그대로) */}
        <div ref={boxRef} className="relative mt-6 flex lg:mt-4 flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(15,23,42,0.08)] ring-1 ring-slate-200 lg:h-[464px]">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-200 pl-4 pr-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="ml-3 truncate text-[14px] font-medium text-slate-600" aria-hidden="true">요청 상세 · 예시 화면</span>
            <span className="ml-auto hidden rounded-md bg-slate-100 px-2 py-0.5 text-[14px] font-semibold text-slate-600 sm:inline" aria-hidden="true">로그인 후 화면</span>
            {!reduce && k === LAST && (
              <button
                type="button"
                onClick={() => { setPaused(false); setI(0) }}
                className={`ml-auto inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 motion-reduce:transition-none sm:ml-2 ${FOCUS}`}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5" /></svg>
                다시 보기
              </button>
            )}
          </div>
          <p className="sr-only">
            화주 요청 상세 예시: 배차 대기, 수락 대기, 배차됨, 운송 중, 하차 완료, 완료 순으로 단계와 시각이 바뀌고, 기사님이 수락 · 출발 · 상차 · 하차할 때마다 알림 종에 알림이 들어오는 모습. 이름과 번호는 예시예요.
          </p>

          <div className="relative flex min-h-0 flex-1 bg-page">
            {/* 재생 중에는 예시 창 = 멈춤 단추 (단추를 따로 두지 않음) */}
            {!reduce && k < LAST && (
              <button
                type="button"
                onClick={() => setPaused((v) => !v)}
                aria-pressed={paused}
                aria-label={paused ? '진행 상황 예시 다시 재생' : '진행 상황 예시 멈추기'}
                className={`group/win absolute inset-0 z-30 cursor-pointer ${FOCUS} focus-visible:ring-inset focus-visible:ring-offset-0`}
              >
                <span aria-hidden="true" className={`pointer-events-none absolute left-1/2 top-3 flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-900/90 px-3 text-[14px] font-semibold text-white shadow-[0_8px_20px_rgba(15,23,42,0.18)] transition-opacity duration-200 motion-reduce:transition-none ${paused ? 'opacity-100' : 'opacity-0 group-hover/win:opacity-100 group-focus-visible/win:opacity-100'}`}>
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">{paused ? <path d="M5 3.5v9l7.5-4.5z" /> : <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" />}</svg>
                  {paused ? '멈춤 · 눌러서 재생' : '눌러서 멈추기'}
                </span>
              </button>
            )}
            <div className="flex min-w-0 flex-1" aria-hidden="true">
            <OfficeRail count={count} note={!reduce && note ? { k, title: note } : null} />
            <div className="min-w-0 flex-1 p-2.5 sm:p-4">
              <DetailTop data={data} now={now} />
              <div className="mt-3 grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-4">
                <div className="grid gap-3">
                  <NowBox data={data} now={now} />
                  {/* ② 시각 3칸: 요청 상세의 TimesCard 그대로 */}
                  <TimesCard data={data} now={now} arriveMs={arriveOf(data)} late={false} delay={0} />
                </div>
                {data.status === 'REQUESTED' ? <ApplicantBox now={now} /> : <DriverBox data={data} now={now} />}
              </div>
            </div>
            </div>
          </div>
        </div>

    </Stage>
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

/** 배차 대기 동안: 지원한 기사님 (RequestApplicants ApplicantRow 와 같은 줄) */
function ApplicantBox({ now }) {
  const ago = Math.round((now - M(8, 15)) / 60000)
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-3 px-5 pt-3">
        <p className="text-[16px] font-bold leading-6 text-gray-900">지원한 기사님</p>
        <span className="text-[14px] font-semibold text-gray-600">검토 중 1명</span>
      </div>
      <div className="px-5 pb-3.5 pt-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={DRIVER.driverName} />
            <div className="min-w-0">
              <p className="text-[16px] font-semibold leading-6 text-gray-900">{DRIVER.driverName} 기사님</p>
              <p className="text-[14px] leading-5 tabular-nums text-gray-600">평점 4.8 · 12건 · {ago}분 전 지원</p>
            </div>
          </div>
          <p className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-gray-800"><span className="h-2 w-2 rounded-full bg-amber-500" />검토 중</p>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-[14px] font-semibold leading-5 text-gray-700">
          <PlateChip number={DRIVER.plateNumber} />
          <span>카고 1톤</span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2 text-[15px] font-semibold">
          <span className="flex h-11 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-800">거절</span>
          <span className="flex h-11 items-center justify-center rounded-lg bg-indigo-700 text-white">선정하기</span>
        </div>
      </div>
    </div>
  )
}

/** 배차 뒤: 배차 기사 (SideCards DriverCard 와 같은 줄 · 같은 상태 이름 · 색). 수락하면 전화 버튼이 올라옴 */
const CHIP_TONE = { PENDING: STATUS_TONE.REQUESTED, ACCEPTED: STATUS_TONE.ASSIGNED, DEPARTED: STATUS_TONE.ASSIGNED, PICKED_UP: STATUS_TONE.ASSIGNED, DELIVERED: STATUS_TONE.DELIVERED, COMPLETED: STATUS_TONE.COMPLETED }
function DriverBox({ data, now }) {
  const d = data.assignment
  const pending = d.status === 'PENDING'
  const tone = CHIP_TONE[d.status] ?? STATUS_TONE.CANCELLED
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-3 px-5 pt-3">
        <p className="text-[16px] font-bold leading-6 text-gray-900">배차 기사</p>
        <span key={d.status} className={`inline-flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold motion-safe:animate-[co-pop_240ms_var(--co-eo)_both] ${tone.chip}`}><span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{ASSIGNMENT_STATUS[d.status]?.label}</span>
      </div>
      <div className="px-5 pb-3.5 pt-2.5">
        <div className="flex items-center gap-3">
          <Avatar name={d.driverName} />
          <div className="min-w-0">
            <p className="text-[17px] font-bold leading-6 text-gray-900">{d.driverName} 기사님</p>
            <p className="text-[14px] leading-5 tabular-nums text-gray-600">{pending ? `${shortMs(toMs(d.assignedAt), now)} 선정` : `${shortMs(toMs(d.acceptedAt), now)} 수락`}</p>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-[14px] font-semibold leading-5 text-gray-700">
          <PlateChip number={d.plateNumber} />
          <span>카고 1톤 · 조건에 맞음</span>
        </div>
        {pending ? (
          <p className="mt-2.5 min-h-11 text-[14px] font-semibold leading-5 text-amber-800">기사님이 수락하면 연락처가 보여요 · {hhmm(toMs(d.acceptDeadline))}까지 응답</p>
        ) : (
          <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-[15px] font-semibold motion-safe:animate-[co-up_320ms_var(--co-eo)_both]">
            <span className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-3 text-white">전화 <span className="tabular-nums">{d.driverPhone}</span></span>
            <span className="flex h-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-gray-800">문자</span>
          </div>
        )}
      </div>
    </div>
  )
}

function Avatar({ name }) {
  return <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gray-200 text-[16px] font-bold text-gray-700">{name.slice(0, 1)}</span>
}
