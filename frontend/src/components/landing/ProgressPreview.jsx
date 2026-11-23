import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS, PauseToggle } from '../common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { ASSIGNMENT_STATUS, areaShort, driveTime, num, toMs } from '../../utils/format'
import { CARD, STATUS_TONE } from '../company/office'
import { PlateChip, StatusChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'
import { arriveOf, nowText, shortMs, stepsOf } from '../company/detail/detailText'

/*
 * 메인 "진행 상황" 섹션 (#progress): 로그인 후 화주 요청 상세 윗부분(머리 · ① 지금 · 배차 기사)을 미리 보여 주는 예시.
 * 제목 · 설명 · 단계 · 시각 글자는 실제 화면이 쓰는 detailText 의 nowText · stepsOf 로 만든다 → 앱 문구와 어긋나지 않음.
 * 왼쪽 메뉴는 CompanyLayout 메뉴 그대로 (홈 / 운송 관리 / 회사 / 계정). 위치(지도) 기능은 앱에 없어서 보여 주지 않음.
 * 단계가 몇 초마다 넘어감 (화면에 보일 때만). 멈춤 버튼 · 움직임 줄이기면 "운송 중" 한 장면에 멈춤.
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
const PHASES = [
  { data: { ...SHIP, status: 'REQUESTED', assignment: null }, now: M(8, 40) },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: { ...DRIVER, status: 'PENDING' } }, now: M(9, 8) },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: A1 }, now: M(9, 15) },
  { data: { ...SHIP, status: 'ASSIGNED', assignment: A2 }, now: M(11, 45) },
  { data: { ...SHIP, status: 'PICKED_UP', assignment: A3 }, now: M(13, 10) },
  { data: { ...SHIP, status: 'DELIVERED', assignment: A4 }, now: M(14, 2) },
  { data: { ...SHIP, status: 'COMPLETED', assignment: { ...A4, status: 'COMPLETED', endedAt: T(14, 20) } }, now: M(14, 25) },
]
const STILL = 4 // 움직임 줄이기 · 처음 그림: 운송 중
const PHASE_MS = 3200

// 화주 메뉴 (CompanyLayout GROUPS 와 같은 이름 · 순서). 지금 = 전체 요청 (요청 상세는 이 메뉴 아래)
const ICON = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10',
  list: 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01',
  recurring: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
  members: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3.5 3.5 0 100-7M19 14.5A7 7 0 0122 21',
  vehicle: 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4',
  report: 'M5 21V4M5 4h11l-2 4 2 4H5',
  me: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
}
const MENU = [
  { items: [{ label: '홈', icon: ICON.home }] },
  { title: '운송 관리', items: [
    { label: '전체 요청', icon: ICON.list, on: true },
    { label: '배차 대기', status: 'REQUESTED' }, { label: '배차됨', status: 'ASSIGNED' }, { label: '운송 중', status: 'PICKED_UP' },
    { label: '하차 완료', status: 'DELIVERED' }, { label: '완료 내역', status: 'COMPLETED' }, { label: '취소 내역', status: 'CANCELLED' },
    { label: '정기 배송', icon: ICON.recurring },
  ] },
  { title: '회사', items: [{ label: '소속 기사', icon: ICON.members }, { label: '회사 차량', icon: ICON.vehicle }] },
  { title: '계정', items: [{ label: '신고 · 제재', icon: ICON.report }, { label: '내 정보', icon: ICON.me }] },
]

const SR = { done: '끝남', cur: '지금', todo: '아직' }

export default function ProgressPreview() {
  const boxRef = useRef(null)
  const reduce = useReducedMotion()
  const [inView, setInView] = useState(false)
  const [paused, setPaused] = useState(false)
  const [i, setI] = useState(STILL)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (reduce || paused || !inView) return
    const t = setTimeout(() => setI((v) => (v + 1) % PHASES.length), PHASE_MS)
    return () => clearTimeout(t)
  }, [i, reduce, paused, inView])

  const { data, now } = PHASES[reduce ? STILL : i]

  return (
    <section id="progress" className="bg-page">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <h2 className="text-[32px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">
            짐을 맡긴 뒤에도
            <br />
            어느 단계인지 보여요
          </h2>
          <p className="text-lg leading-relaxed text-slate-600 sm:text-xl">
            기사님이 출발 · 상차 · 하차를 누르면 <strong className="font-semibold text-slate-900">시각과 함께</strong> 화주 화면에 남아요.
            요청 상세는 30초마다 저절로 다시 확인해요.
          </p>
        </div>

        {/* 예시 화면 창 (그림이라 낭독기에는 아래 한 줄 설명만) */}
        <div ref={boxRef} className="relative mt-12 overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(15,23,42,0.08)] ring-1 ring-slate-200 lg:mt-16">
          <div className="flex h-14 items-center gap-2 border-b border-slate-200 pl-4 pr-2">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" aria-hidden="true" />
            <span className="ml-3 truncate text-[14px] font-medium text-slate-600" aria-hidden="true">요청 상세 · 예시 화면</span>
            <span className="ml-auto hidden rounded-md bg-slate-100 px-2 py-0.5 text-[14px] font-semibold text-slate-600 sm:inline" aria-hidden="true">로그인 후 화면</span>
            {!reduce && <PauseToggle size="lg" paused={paused} onToggle={() => setPaused((v) => !v)} className="ml-auto shrink-0 sm:ml-3" />}
          </div>
          <p className="sr-only">
            화주 요청 상세 예시: 배차 대기, 수락 대기, 배차됨, 운송 중, 하차 완료, 완료 순으로 단계와 시각이 바뀌는 모습. 이름과 번호는 예시예요.
          </p>

          <div className="flex bg-page" aria-hidden="true">
            <OfficeMenu />
            <div className="min-w-0 flex-1 p-2.5 sm:p-6">
              <DetailTop data={data} now={now} />
              <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <NowBox data={data} now={now} />
                {data.status === 'REQUESTED' ? <ApplicantBox now={now} /> : <DriverBox data={data} now={now} />}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-slate-600">예시 화면이에요. 화주로 가입하고 인증하면 내 운송 건을 이렇게 볼 수 있어요.</p>
          <Link to="/signup?role=COMPANY" className={`inline-flex h-11 items-center rounded-xl bg-slate-900 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none ${FOCUS}`}>
            화주로 시작하기
          </Link>
        </div>
      </div>
    </section>
  )
}

/** 화주 왼쪽 메뉴 (그림, lg 이상) — CompanyLayout 사이드바와 같은 이름 · 순서 · 모양 */
function OfficeMenu() {
  return (
    <div className="hidden w-60 shrink-0 border-r border-gray-200 bg-white px-4 py-5 lg:block">
      <div className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 text-[15px] font-semibold text-white">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        운송 요청하기
      </div>
      <div className="mt-5 flex flex-col gap-4">
        {MENU.map((g, gi) => (
          <div key={gi}>
            {g.title && <p className="mb-1 px-3 text-[14px] font-semibold leading-5 text-gray-600">{g.title}</p>}
            {g.items.map((m) => (
              <div key={m.label} className={`flex h-10 items-center gap-2.5 rounded-lg pl-3 pr-2.5 text-[15px] ${m.on ? 'bg-gray-100 font-bold text-gray-900' : 'font-semibold text-gray-600'}`}>
                {m.icon ? (
                  <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${m.on ? 'text-gray-900' : 'text-gray-500'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={m.icon} /></svg>
                ) : (
                  <span className="grid w-5 shrink-0 place-items-center"><span className={`h-2 w-2 rounded-full ${STATUS_TONE[m.status].dot}`} /></span>
                )}
                {m.label}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** 요청 상세 머리 (DetailHeader 와 같은 줄: 이름 + 상태 / 경로 · km · 운행 시간 / 요청 번호 · 등록) */
function DetailTop({ data, now }) {
  const pending = data.status === 'ASSIGNED' && data.assignment?.status === 'PENDING'
  return (
    <div>
      <p className="text-[15px] font-semibold text-gray-600">‹ 요청 목록</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[22px] font-bold leading-8 text-gray-900 sm:text-[24px]">
        {areaShort(data.pickupSido, data.pickupSigungu)} → {areaShort(data.deliverySido, data.deliverySigungu)}
        <StatusChip status={data.status} pending={pending} />
      </p>
      <p className="mt-0.5 text-[16px] font-medium leading-6 text-gray-700">{num(data.distanceKm, 'km')} · {driveTime(data.distanceKm)}</p>
      <p className="mt-0.5 text-[14px] leading-5 tabular-nums text-gray-600">요청 {data.shipmentId} · {shortMs(toMs(data.requestedAt), now)} 등록 · 차량 1대분</p>
    </div>
  )
}

/** ① 지금 (NowCard 와 같은 글자 · 모양, 새로고침 단추 대신 글자만) */
function NowBox({ data, now }) {
  const arriveMs = arriveOf(data)
  const t = nowText(data, now, arriveMs, null)
  const { steps } = stepsOf(data, now, arriveMs, null)
  const last = steps.length - 1
  const active = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED'].includes(data.status)
  return (
    <div className={CARD}>
      <div className="px-5 pt-[18px]">
        <p className="text-[20px] font-bold leading-7 text-gray-900">
          {t.head}<span className="text-[15px] font-medium text-gray-600">{t.extra}</span>
        </p>
        <p className="mt-0.5 text-[15px] leading-[22px] text-gray-600">{t.sub}</p>
      </div>
      {t.warn && <p className="mt-3.5 bg-red-50 px-5 py-2.5 text-[15px] font-semibold leading-[22px] text-red-700">{t.warn}</p>}
      <ol className="grid grid-cols-6 px-5 pb-4 pt-5">
        {steps.map((s, k) => {
          const lineEnd = k === last ? 'right-auto w-1.5' : 'right-0'
          return (
            <li key={s.label} className="relative min-w-0 pr-2 pt-[22px]">
              <span className={`absolute top-[5px] h-0.5 ${k === 0 ? 'left-1.5' : 'left-0'} ${lineEnd} transition-colors duration-500 motion-reduce:transition-none ${s.state === 'done' ? 'bg-indigo-700' : 'bg-gray-200'}`} />
              <i className={`absolute left-0 rounded-full transition-colors duration-500 motion-reduce:transition-none ${s.state === 'cur' ? '-top-px h-3.5 w-3.5 border-[3px] border-indigo-700 bg-white' : s.state === 'done' ? 'top-0 h-3 w-3 border-2 border-indigo-700 bg-indigo-700' : 'top-0 h-3 w-3 border-2 border-gray-300 bg-white'}`} />
              <b className={`block text-[14px] font-semibold leading-5 ${s.state === 'cur' ? 'text-indigo-700' : s.state === 'done' ? 'text-gray-900' : 'text-gray-600'}`}>
                {s.label}<span className="sr-only"> {SR[s.state]}</span>
              </b>
              <span className={`block text-[14px] leading-5 tabular-nums ${s.state === 'cur' ? 'font-semibold text-indigo-700' : s.state === 'done' ? 'text-gray-700' : 'text-gray-600'}`}>
                {s.text || ' '}
              </span>
            </li>
          )
        })}
      </ol>
      {active && (
        <p className="border-t border-gray-100 px-5 py-2.5 text-[14px] leading-5 tabular-nums text-gray-600">{hhmm(now)} 확인 · 30초마다 자동</p>
      )}
    </div>
  )
}

/** 배차 대기 동안: 지원한 기사님 (RequestApplicants ApplicantRow 와 같은 줄) */
function ApplicantBox({ now }) {
  const ago = Math.round((now - M(8, 15)) / 60000)
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-3 px-5 pt-3.5">
        <p className="text-[16px] font-bold leading-6 text-gray-900">지원한 기사님</p>
        <span className="text-[14px] font-semibold text-gray-600">검토 중 1명</span>
      </div>
      <div className="px-5 py-3.5">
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
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] font-semibold leading-5 text-gray-700">
          <PlateChip number={DRIVER.plateNumber} />
          <span>카고 1톤</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[15px] font-semibold">
          <span className="flex h-11 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-800">거절</span>
          <span className="flex h-11 items-center justify-center rounded-lg bg-indigo-700 text-white">선정하기</span>
        </div>
      </div>
    </div>
  )
}

/** 배차 뒤: 배차 기사 (SideCards DriverCard 와 같은 줄 · 같은 상태 이름 · 색) */
const CHIP_TONE = { PENDING: STATUS_TONE.REQUESTED, ACCEPTED: STATUS_TONE.ASSIGNED, DEPARTED: STATUS_TONE.ASSIGNED, PICKED_UP: STATUS_TONE.ASSIGNED, DELIVERED: STATUS_TONE.DELIVERED, COMPLETED: STATUS_TONE.COMPLETED }
function DriverBox({ data, now }) {
  const d = data.assignment
  const pending = d.status === 'PENDING'
  const tone = CHIP_TONE[d.status] ?? STATUS_TONE.CANCELLED
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-3 px-5 pt-3.5">
        <p className="text-[16px] font-bold leading-6 text-gray-900">배차 기사</p>
        <span className={`inline-flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold ${tone.chip}`}><span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{ASSIGNMENT_STATUS[d.status]?.label}</span>
      </div>
      <div className="px-5 pb-4 pt-3">
        <div className="flex items-center gap-3">
          <Avatar name={d.driverName} />
          <div className="min-w-0">
            <p className="text-[18px] font-bold leading-[26px] text-gray-900">{d.driverName} 기사님</p>
            <p className="text-[14px] leading-5 tabular-nums text-gray-600">{pending ? `${shortMs(toMs(d.assignedAt), now)} 선정` : `${shortMs(toMs(d.acceptedAt), now)} 수락`}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] font-semibold leading-5 text-gray-700">
          <PlateChip number={d.plateNumber} />
          <span>카고 1톤 · 조건에 맞음</span>
        </div>
        {pending ? (
          <p className="mt-2.5 text-[14px] font-semibold leading-5 text-amber-800">기사님이 수락하면 연락처가 보여요 · {hhmm(toMs(d.acceptDeadline))}까지 응답</p>
        ) : (
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-[15px] font-semibold">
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
