import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { areaShort, driveTime, num, toMs } from '../../utils/format'
import { CARD } from '../company/office'
import { StatusChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'
import { arriveOf, nowText, shortMs, stepsOf } from '../company/detail/detailText'
import { CTA, EYEBROW, H2, WIDE, calcFee, easeIO as ease, mix, seg, useDesktop } from '../../pages/main/shared'
import { BrandLayer, BrandStatic, TAG } from '../../pages/main/BrandScene'
import { scrollToSmooth, setScrollCeiling } from '../../pages/main/smoothScroll'
import Stage from '../../pages/main/Stage'
import { TimesCard } from '../company/detail/InfoCards'
import ProgressMap from './ProgressMap'
import { Laptop, PhoneBody } from './DeviceIntro'

/*
 * 메인 "이용 방법" 섹션 (#how): 한 섹션 안에서 이어지는 토스식 스크롤 이야기 (PC)
 *   검은 화면 로고 장면(BrandScene BrandLayer) → 로고가 아래에서 올라온 기사님 휴대폰 화면이 됨 →
 *   "지원이 선정되었습니다" 알림 → [배차 수락] → 휴대폰이 돌아 사라지고 화주 노트북이 돌아 들어옴 →
 *   왼쪽 아래 단계 글이 아래에서 올라오며 바뀌고, 노트북은 그 단계 장면들을 차례로 보여 줌
 *   섹션이 아홉 화면 남짓, 안쪽 한 화면이 붙어 있는 동안 스크롤한 만큼 진행 (되감기도 됨). 자리 표는 AT 위 주석
 * 휴대폰 · 태블릿 · 움직임 줄이기: 연출 없이 로고 띠 + 단계 글 + 완료 장면
 * 화면 글자는 실제 화면이 쓰는 detailText 의 nowText · stepsOf 로 만든다 → 앱 문구와 어긋나지 않음.
 * 휴대폰 알림 · 단추 글은 기사 앱과 같음 (지원 선정 알림 → 진행 중 수락 대기 카드)
 * 왼쪽 아이콘 줄 = 화주 사이드바 윗부분. 운송 경로 그림(ProgressMap)은 "단계에 맞춘 예시 그림" (앱에 위치 기능 없음)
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

// 왼쪽 단계 글 · 그 단계 동안 오른쪽 화면이 차례로 보여 줄 장면(PHASES 번호)
const STORY = [
  { short: '화물 등록', t: '화물을 등록하면', d: '주소 · 화물 · 일정을 넣으면 요금이 바로 나오고, 요청은 모든 기사님의 요청 찾기에 올라가요.', phases: [0] },
  { short: '기사 선정과 수락', t: '지원한 기사님 중에서\n골라 맡겨요', d: '차종과 톤수에 맞는 차가 있는 기사님만 지원할 수 있어요. 고른 기사님이 수락하면 배차가 확정되고, 우리 회사 기사님에게 바로 맡길 수도 있어요.', phases: [1, 2] },
  { short: '운송 중 확인', t: '어느 단계인지\n화면에서 바로 봐요', d: '기사님이 출발 · 상차 · 하차를 누르면 시각과 함께 화주 화면에 남아요. 화면은 30초마다 저절로 확인해요.', phases: [3, 4] },
  { short: '하차와 완료 확인', t: '하차가 끝나면\n완료 확인으로 마무리해요', d: '기사님이 하차를 마치면 화주가 완료 확인을 눌러 운송을 끝내요. 운송 기록과 요금은 그대로 남아요.', phases: [5, 6] },
]
const HOLD_MS = 1600 // 한 단계 안에서 다음 장면으로 넘어가는 간격
const SCREEN_H = Math.round((1120 * 0.96 - 24) / 1.6) // 노트북 화면 = 16:10 (뚜껑 폭 96% − 테두리 24px)
const SCREEN_ZOOM = 1.2 // 화면 속 앱 화면 배율 (16:10 화면을 빈 곳 없이 채우고 글자도 크게)
const BASE_W = 1120 // 노트북 원래 폭. 오른쪽 칸 폭에 맞춰 통째로 줄이거나 키움 (글자 배치가 깨지지 않게, 화면 높이를 넘지 않게)

/**
 * 안쪽을 BASE_W 폭으로 그린 뒤 바깥 칸 폭(글 옆 ~ 화면 오른쪽 끝)에 맞춰 통째로 줄이거나 키움.
 * 위는 왼쪽 글 첫 줄과 같은 높이에서 시작하므로, 거기서 화면 아래(여백 BOTTOM)까지 안 넘게. 바깥 높이는 맞춘 높이로
 */
const BOTTOM = 28
function useFit(outer, inner) {
  const [fit, setFit] = useState({ s: 1, h: 0 })
  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return undefined
    const read = () => {
      const h = i.offsetHeight
      let top = 0 // 붙어 있는 판(sticky) 위에서 노트북 위까지
      for (let e = o; e && !e.classList.contains('sticky'); e = e.offsetParent) top += e.offsetTop
      const s = Math.min(o.clientWidth / BASE_W, h ? (window.innerHeight - top - BOTTOM) / h : 1)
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

// 이용 방법 = 스크롤 + 자동 재생을 섞은 이야기 (PC)
//   스크롤: 검은 화면에서 "화물 ── 잇다" 경로 선이 로딩처럼 70%까지 차오름 (t 0.1 → T_AUTO)
//   자동 재생(AUTO, 약 9.5초, 한 번 시작하면 끝까지): 선이 확 이어짐 → 화물잇다 로고 → 화물이 트럭 짐칸에 쏙 → 소개 →
//     휴대폰이 올라오고 로고가 휴대폰 화면으로 → 화면 켜짐 → "지원이 선정되었습니다" 알림 → 손가락 → [배차 수락] → 수락했어요 →
//     휴대폰이 살짝 들렸다가 뒤로 기울며 바닥 틈으로 쏙 → 틈이 빛 점으로 모임 → 노트북 본체 · 뚜껑이 열림 → 빛 점이 노트북 화면으로 →
//     화면에 로고 → 화면 켜짐 · 바탕이 밝아지고 제목
//     재생 중에는 아래로 더 내려도 화면이 연출 자리(T_HOLD)에 머묾 (setScrollCeiling). 위로는 언제든 올라갈 수 있고,
//     T_AUTO 보다 조금 더 위로 올라가면 처음 상태로 (다시 내려오면 다시 재생)
//     바로가기 · 스크롤바 끌기 · End 키처럼 한 번에 멀리 건너뛰어 온 경우는 재생 없이 끝 모습으로
//     이미 한 번 본 경우(이 탭)는 짧게: 로고 장면까지 그대로 → 로고가 덩어리째 작아져 노트북 화면(검정) 가운데 로고 자리로 →
//       그 순간 주변이 흰색으로 (노트북이 켜지는 것처럼) → 화면 켜짐 (AUTO_B, 휴대폰 · 빛 점 없음)
//     재생 중에는 아래 가운데 [건너뛰기]
//   스크롤: 제목 → 이용 방법 1~4단계 (단계마다 한 화면). 노트북 안 장면은 자동으로 하나씩 (건너뛰지 않음)
const T_AUTO = 0.9 // 선이 70%에 닿는 자리 = 자동 재생 시작
const T_HOLD = 0.95 // 자동 재생 중 머무는 자리 (이보다 아래로 못 내려감)
const T_RESET = T_AUTO - 0.25 // 이보다 위로 올라가면 처음 상태로
const T_INTRO_END = T_HOLD + 0.45 // 제목이 보이는 끝 (그 뒤 같은 자리에 단계 글)
const T_STEP0 = T_HOLD + 0.9 // 1단계 자리
const T_MAX = T_STEP0 + 3.6 // 4단계도 한 화면 남짓 머묾
const T_ABSORB = T_STEP0 + 3.15 // 이보다 아래: 왼쪽 글이 노트북 화면으로 들어가고 뚜껑이 닫힘 (시간 애니메이션, 위로 가면 되돌아옴)
// 섹션 맞춤이 멈출 자리 (제목 · 단계마다 · 섹션 끝 = 노트북이 닫히는 자리: 길이는 그대로, 닫히는 걸 다 보고 다음 섹션으로)
const SNAP_T = [T_HOLD, T_STEP0, T_STEP0 + 1, T_STEP0 + 2, T_STEP0 + 3, T_MAX]
// 자동 재생 시각표 (ms)
const AUTO = {
  snap: [0, 1700], // 로고 장면 마무리 (BrandScene)
  exit: [2300, 3300], // 글이 빠지고 휴대폰이 올라오며 로고가 휴대폰 화면으로
  boot: [3300, 3600], // 휴대폰 화면 켜짐
  in: 3600, aim: 4800, tap: 5400, done: 5600, // 알림 → 손가락 → 누름 → 수락했어요
  wind: [6300, 6550], // 휴대폰이 살짝 들림 (쏙 들어가기 전 준비)
  sink: [6550, 7050], // 뒤로 기울며 바닥 틈으로 쏙
  slot: [6350, 7300], // 바닥 틈: 나타남 → 휴대폰이 들어가면 번쩍 → 빛 점으로 모임
  shown: 7000, lid: 7100, // 노트북 본체 → 뚜껑 열림 (1.2초)
  send: [7800, 8350], // 빛 점이 노트북 화면으로
  logo: 8350, on: 8900, // 화면에 로고 → 켜짐 (바탕도 밝아짐)
  text: [9000, 9400], // 제목
  end: 9500,
}
// 두 번째부터(이 탭에서 이미 봄): 로고 장면까지만 그대로 → 노트북이 열리고 → "심볼 + 화물잇다"가 덩어리째 작아져 노트북 화면 가운데 로고 자리로
//   → 바뀌어 들어가는 순간(logo) 주변이 흰색으로 → 화면 켜짐
const AUTO_B = {
  snap: [0, 1700],
  shown: 1800, lid: 1900, // 노트북 본체 → 뚜껑 열림 (1.2초)
  exit: [2200, 3300], // 한 줄 소개는 흐려지며 빠지고, 로고가 살짝 떠올랐다가 둥글게 날아 노트북 화면 가운데로
  logo: 3300, // 노트북 화면 로고로 바뀜(닿는 순간 빛이 퍼짐) + 주변이 흰색으로
  on: 4100,
  text: [4200, 4600],
  end: 4700,
}
const SCREEN_MARK = 32 // 노트북 화면 로고(Logo)의 심볼 크기 (h-8) → 두 번째 재생에서 로고가 이 크기로 줄어들어 들어감
const CATCH_MS = 420 // 스크롤이 단계를 앞질렀을 때 노트북 화면이 장면을 하나씩 따라가는 간격 (건너뛰지 않되 너무 늦지 않게)
const PHONE_W = 268
const PHONE_H = 560
const BOOT = 72 // 휴대폰 켜짐 화면의 로고 크기 (DeviceIntro PhoneBody 와 같게)
const FEE_1024 = calcFee({ km: 35, ton: '1' }).total
const DARK = 'var(--color-slate-950)'
const easeIn = (x) => x * x * x
// 자동 재생을 한 번 보면(끝까지 보거나 건너뛰면) 이 탭에서는 다음부터 짧게 (AUTO_B: 로고 장면 → 바로 노트북)
const SEEN_KEY = 'hwm-how-seen'
const seen = () => { try { return sessionStorage.getItem(SEEN_KEY) === '1' } catch { return false } }
const markSeen = () => { try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* 저장 못 하면 다음에 또 재생 */ } }

export default function HowStory() {
  const reduce = useReducedMotion()
  const desk = useDesktop()
  // 휴대폰 · 태블릿 · 움직임 줄이기: 연출 없이 로고 띠 + 단계 글 + 완료 장면
  if (!desk || reduce) return <HowStatic />
  return <HowLive />
}

function HowLive() {
  const secRef = useRef(null)
  const stickyRef = useRef(null)
  const slotRef = useRef(null)
  const textRef = useRef(null)
  const outerRef = useRef(null)
  const innerRef = useRef(null)
  const fit = useFit(outerRef, innerRef)
  const [t, setT] = useState(0)
  const [geo, setGeo] = useState({ w: 1440, h: 900, sx: 1000, sy: 480, sw: 900, sh: 500 })
  // 자동 재생: idle(아직) → playing(재생 중, ms 가 흐름) → done(끝 모습)
  const [phase, setPhase] = useState('idle')
  const [ms, setMs] = useState(0)
  const [brief, setBrief] = useState(false) // 짧은 재생 (AUTO_B)
  const phaseRef = useRef('idle')
  const P = brief ? AUTO_B : AUTO

  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const el = secRef.current
      if (!el) return
      const v = Math.max(0, Math.min(T_MAX, -el.getBoundingClientRect().top / window.innerHeight))
      setT(v)
      const p = phaseRef.current
      if (p === 'idle' && v >= T_AUTO) {
        // 바로가기(앵커)나 스크롤바 끌기 · End 키처럼 한 번에 멀리 건너뛴 경우는 재생 없이 끝 모습 (붙잡아 되돌리지 않음),
        // 휠 · 트랙패드로 내려왔으면(빨리 내려도 한 프레임에 한 화면 넘게는 안 감) 재생
        //   이미 한 번 봤으면 짧게(로고 장면 → 바로 노트북)
        const jumped = Date.now() - Number(document.documentElement.dataset.anchorJump || 0) < 2000 || v > T_HOLD + 1
        if (jumped) { phaseRef.current = 'done'; setPhase('done'); setBrief(false); setMs(AUTO.end) } else { phaseRef.current = 'playing'; setPhase('playing'); setBrief(seen()); setMs(0) }
      } else if (p !== 'idle' && v < T_RESET) {
        phaseRef.current = 'idle'
        setPhase('idle')
        setMs(0)
      }
    }
    const measure = () => {
      const st = stickyRef.current?.getBoundingClientRect()
      // 노트북 화면의 가운데 · 크기: 뚜껑이 돌아가 있어도 맞게, 줄이기 전 자리(offset)에 줄인 비율을 곱해 셈
      const inner = innerRef.current
      const ir = inner?.getBoundingClientRect()
      const scr = inner?.querySelector('[data-screen]')
      let sl = null
      if (ir && scr) {
        const k = ir.width / inner.offsetWidth
        let ox = 0
        let oy = 0
        for (let e = scr; e && e !== inner; e = e.offsetParent) { ox += e.offsetLeft; oy += e.offsetTop }
        sl = { left: ir.left + ox * k, top: ir.top + oy * k, width: scr.offsetWidth * k, height: scr.offsetHeight * k }
      }
      const tb = textRef.current?.getBoundingClientRect()
      if (st && sl) {
        setGeo({
          w: st.width, h: st.height, sx: sl.left - st.left + sl.width / 2, sy: sl.top - st.top + sl.height / 2, sw: sl.width, sh: sl.height,
          tx: tb ? tb.left - st.left + tb.width / 2 : 300, ty: tb ? tb.top - st.top + 160 : 300,
        })
      }
      read()
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(read) }
    raf = requestAnimationFrame(measure)
    const ro = new ResizeObserver(() => requestAnimationFrame(measure))
    if (slotRef.current) ro.observe(slotRef.current)
    if (outerRef.current) ro.observe(outerRef.current) // 크기를 맞추면(높이가 바뀌면) 다시 잼
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', measure) }
  }, [])

  // 재생 중: 시계를 돌리고, 아래로는 T_HOLD 까지만 내려가게 묶음. 끝나면 풂
  useEffect(() => {
    if (phase !== 'playing') return undefined
    const el = secRef.current
    if (el) setScrollCeiling(Math.round(el.getBoundingClientRect().top + window.scrollY + T_HOLD * window.innerHeight))
    const end = brief ? AUTO_B.end : AUTO.end
    const t0 = performance.now()
    let raf = 0
    const tick = (now) => {
      const v = now - t0
      if (v >= end) { markSeen(); setMs(end); phaseRef.current = 'done'; setPhase('done'); return }
      setMs(v)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); setScrollCeiling(null) }
  }, [phase, brief])

  // 단계 (스크롤 자리) · 노트북 화면 장면 k
  //   장면은 늘 한 칸씩만 앞으로 감: 스크롤이 단계를 앞질렀으면 CATCH_MS 마다 하나씩 따라가고(빨리 내려도 상차 → 하차 → 완료를 건너뛰지 않음),
  //   단계 안에서는 HOLD_MS 마다 다음 장면, 단계의 마지막 장면에서 멈춤. 위로 되돌아가면 그 단계 첫 장면으로 바로
  const step = Math.max(0, Math.min(STORY.length - 1, Math.round(t - T_STEP0)))
  const phases = STORY[step].phases
  const first = phases[0]
  const last = phases[phases.length - 1]
  const showing = phase === 'done'
  const [k, setK] = useState(0)
  useEffect(() => {
    if (!showing) return undefined
    const next = k > last ? first : k < last ? k + 1 : null
    if (next == null) return undefined
    const tm = setTimeout(() => setK(next), k > last ? 0 : k < first ? CATCH_MS : HOLD_MS)
    return () => clearTimeout(tm)
  }, [showing, k, first, last])

  // ── 스크롤 자리 t · 재생 시각 ms 로 모든 값 계산 ──
  const { w, h, sx, sy, sh, tx = 300, ty = 300 } = geo
  const cx = w / 2
  const cy = h / 2 + 12
  const A = (range) => seg(ms, range[0], range[1])
  const dark = t > 0.12 && ms < (brief ? AUTO_B.logo : AUTO.on) // 바탕: 검정 ↔ 흰색 (시간으로 바뀜. 짧은 재생은 화면에 로고가 뜰 때)
  // 휴대폰: 아래에서 올라와 가운데 → (수락 뒤) 살짝 들림 → 뒤로 기울며 바닥 틈으로 쏙
  const rise = ease(A(AUTO.exit))
  const wind = ease(A(AUTO.wind))
  const sink = easeIn(A(AUTO.sink))
  const slotY = cy + PHONE_H / 2 + 34 // 바닥 틈 높이 (휴대폰 아래쪽 조금 밑)
  const px = cx
  const py = mix(h + PHONE_H / 2 + 40, cy, rise) - 14 * wind * (1 - sink) + sink * (PHONE_H + 70)
  const tilt = 6 * wind + 30 * sink // 뒤로 젖힘 (rotateX)
  const pScale = 1 + 0.02 * wind - 0.14 * sink
  const sinking = ms >= AUTO.wind[0] // 틈 아래는 잘라서 쏙 들어가 보이게
  const phoneOn = !brief && ms > AUTO.exit[0] - 50 && ms < AUTO.sink[1] + 40
  const boot = 1 - A(AUTO.boot)
  const stage = ms < AUTO.in ? 'idle' : ms < AUTO.aim ? 'in' : ms < AUTO.tap ? 'aim' : ms < AUTO.done ? 'tap' : 'done'
  // 바닥 틈: 나타남 → 휴대폰이 다 들어간 순간 번쩍 → 가운데로 모여 빛 점
  const slotIn = ease(seg(ms, AUTO.slot[0], AUTO.slot[0] + 250))
  const flash = Math.sin(Math.PI * seg(ms, AUTO.sink[1] - 60, AUTO.sink[1] + 220))
  const gather = ease(seg(ms, AUTO.sink[1] + 50, AUTO.slot[1]))
  const slotOn = !brief && ms > AUTO.slot[0] && ms < AUTO.slot[1]
  // 빛 점: 틈 가운데 → 노트북 화면 가운데 (포물선). 짧은 재생에는 없음
  const send = ease(A(AUTO.send))
  const dotOn = !brief && ms > AUTO.slot[1] - 60 && ms < AUTO.send[1]
  const dotX = mix(cx, sx, send)
  const dotY = mix(slotY, sy, send) - Math.sin(send * Math.PI) * 140
  const power = ms >= P.on ? 'on' : ms >= P.logo ? 'logo' : 'off'
  const textIn = ease(A(P.text))
  const intro = t < T_INTRO_END // 제목은 노트북이 켜진 직후 한 번만, 그 뒤 같은 자리에 단계 글
  // 노트북(주인공은 화면)을 화면 오른쪽 끝 가까이까지 (16px 남김: 닫힌 뚜껑이 원근으로 본체보다 아주 살짝 넓어 보이는 몫)
  const bleed = Math.max(0, (w - 1440) / 2) + 40 - 16
  // 섹션 끝(4단계 뒤, 길이는 그대로): 왼쪽 글이 살짝 떠올랐다가 곡선을 그리며 작아져 노트북 화면 속으로 빨려 들어가는 동시에 뚜껑이 닫힘
  //   (함께 시작: 글은 0.65초 만에 화면에 닿아 사라지고, 뚜껑은 처음엔 천천히 내려오다 글이 들어간 뒤 빠르게 덮음.
  //   글이 가는 곳은 조금 내려온 화면 가운데 = 가운데보다 살짝 아래. 글은 노트북보다 위 층이라 화면 위에서 작아지며 사라짐)
  //   스크롤 자리(T_ABSORB)를 넘으면 시간 애니메이션으로 끝까지 (CSS 전환, 위로 가면 뚜껑이 열리고 글이 되돌아옴)
  const absorbed = phase === 'done' && t >= T_ABSORB
  const dx = sx - tx
  const dy = sy + sh * 0.12 - ty

  // 건너뛰기: 바로 끝 모습으로 (이 탭에서는 다시 재생하지 않음)
  const skip = () => { markSeen(); setMs(P.end); phaseRef.current = 'done'; setPhase('done') }

  const goStep = useCallback((n) => {
    const el = secRef.current
    if (el) scrollToSmooth(Math.round(el.getBoundingClientRect().top + window.scrollY + (T_STEP0 + n) * window.innerHeight))
  }, [])

  return (
    <section ref={secRef} id="how" data-anchor-at={T_HOLD + 0.25} data-snap-at={SNAP_T.map((v) => (v / T_MAX).toFixed(4)).join(',')} className="relative" style={{ height: `${(T_MAX + 1) * 100}svh` }}>
      <p className="sr-only">화물잇다 · {TAG}. 기사님이 휴대폰에서 배차를 수락하면 화주 화면에 바로 알려지고, 화주는 요청 상세에서 단계와 시각을 봐요.</p>
      <div
        ref={stickyRef}
        data-tone={dark ? 'dark' : undefined}
        className="sticky top-0 h-svh overflow-hidden"
        style={{ backgroundColor: dark ? DARK : 'white', transition: 'background-color 700ms ease' }}
      >
        {/* 노트북 뒤 옅은 남색 번짐 */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ opacity: textIn, background: 'radial-gradient(55% 60% at 68% 55%, var(--color-indigo-50), transparent 70%)' }} />

        {/* 이용 방법 판: 왼쪽 글 · 오른쪽 노트북 자리 */}
        <div className={`relative mx-auto grid h-full w-full ${WIDE} grid-cols-[minmax(0,0.42fr)_minmax(0,1fr)] items-center gap-8 px-10 pt-16 xl:gap-10`}>
          {/* 왼쪽 위 한 자리: 처음엔 제목, 스크롤하면 제목이 위로 빠지고 그 자리에 단계 글이 아래에서 올라옴 */}
          <div className="relative z-30 h-full" style={{ opacity: textIn, visibility: textIn > 0 ? 'visible' : 'hidden' }}>
            <div ref={textRef} className="absolute inset-x-0 top-[9svh]">
            {/* 빨려 들어감: 가로 · 세로를 다른 곡선으로 움직여 포물선 (세로는 살짝 떠올랐다 내려감) → 크기 · 흐림 · 투명 */}
            <div style={{ translate: absorbed ? `${dx}px 0` : '0 0', transition: `translate ${absorbed ? '650ms cubic-bezier(.5,0,.3,1)' : '800ms cubic-bezier(.2,.8,.2,1)'}` }}>
            <div style={{ translate: absorbed ? `0 ${dy}px` : '0 0', transition: `translate ${absorbed ? '650ms cubic-bezier(.45,-0.3,.5,1)' : '800ms cubic-bezier(.2,.8,.2,1)'}` }}>
            <div
              style={{
                scale: absorbed ? '0.05' : '1',
                opacity: absorbed ? 0 : 1,
                filter: absorbed ? 'blur(3px)' : 'blur(0px)',
                transformOrigin: '50% 160px',
                transition: absorbed
                  ? 'scale 650ms cubic-bezier(.55,0,.35,1), opacity 260ms ease-in 390ms, filter 400ms ease-in 200ms'
                  : 'scale 800ms cubic-bezier(.2,.8,.2,1), opacity 300ms ease-out 150ms, filter 500ms ease-out',
              }}
            >
              <div className={SWAP} style={{ translate: intro ? '0 0' : '0 -56px', opacity: intro ? 1 : 0 }} inert={!intro}>
                <p className={EYEBROW}>이용 방법</p>
                <h2 className={`${H2} mt-2`}>
                  요청부터 도착까지,
                  <br />
                  이렇게 움직여요
                </h2>
                <Link to="/signup?role=COMPANY" className={`${CTA} mt-6`}>화주로 시작하기</Link>
              </div>
              <div className={`absolute inset-x-0 top-0 ${SWAP}`} style={{ translate: intro ? '0 56px' : '0 0', opacity: intro ? 0 : 1 }} inert={intro}>
                <StepText step={step} go={goStep} />
              </div>
            </div>
            </div>
            </div>
            </div>
          </div>

          {/* 노트북: 본체가 나타나고 뚜껑이 경첩을 축으로 열린 뒤 화면이 켜짐 (DeviceIntro Laptop 의 3D 뚜껑) */}
          {/* 위 = 왼쪽 글 첫 줄과 같은 높이(top-[9svh]), 오른쪽 = 화면 오른쪽 끝 가까이. 높이가 모자라면 오른쪽에 붙인 채 작아짐 */}
          <div ref={slotRef} aria-hidden="true" className="relative h-full" style={{ marginRight: -bleed }}>
            <div ref={outerRef} className="absolute inset-x-0 top-[9svh]" style={{ height: fit.h || undefined }}>
              <div ref={innerRef} className="absolute right-0 top-0" style={{ width: BASE_W, transform: `scale(${fit.s})`, transformOrigin: 'top right' }}>
                <Laptop shown={ms >= P.shown} open={ms >= P.lid} power={power} closed={absorbed}><HowScreen k={k} /></Laptop>
              </div>
            </div>
          </div>
        </div>

        {/* 기사님 휴대폰. 쏙 들어갈 때는 바닥 틈(slotY) 아래를 잘라 틈 속으로 사라지게 */}
        {phoneOn && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0" style={{ height: sinking ? slotY : h, overflow: sinking ? 'hidden' : 'visible' }}>
            <div className="absolute left-0 top-0" style={{ transform: `translate(${px - PHONE_W / 2}px, ${py - PHONE_H / 2}px)`, perspective: '1200px' }}>
              <div style={{ transform: `scale(${pScale}) rotateX(${tilt}deg)`, transformOrigin: '50% 100%' }}>
                <PhoneBody stage={stage} fee={FEE_1024} boot={boot} bootMark={seg(ms, AUTO.exit[1] - 80, AUTO.exit[1])} />
              </div>
            </div>
          </div>
        )}
        {/* 휴대폰 밑 그림자 (틈에 가까워질수록 진해졌다가 사라짐) */}
        {phoneOn && sinking && (
          <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-6 w-[240px] rounded-[50%] bg-black/60 blur-md" style={{ transform: `translate(${cx - 120}px, ${slotY - 12}px) scaleX(${1 - 0.4 * sink})`, opacity: 0.5 + 0.5 * sink }} />
        )}

        {/* 바닥 틈 (킥 색 빛 줄) */}
        {slotOn && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-[3px] w-[300px] rounded-full bg-[linear-gradient(90deg,transparent,var(--color-peach-300),transparent)]"
            style={{ transform: `translate(${cx - 150}px, ${slotY - 1}px) scaleX(${slotIn * (1 - gather) + 0.02})`, opacity: slotIn * (0.55 + 0.45 * flash), boxShadow: `0 0 ${10 + 26 * flash}px rgba(255,176,142,${0.4 + 0.5 * flash})` }}
          />
        )}

        {/* 빛 점: 수락이 화주 노트북으로 전해짐 (킥 색) */}
        {dotOn && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-4 w-4 rounded-full bg-peach-300 shadow-[0_0_28px_8px_rgba(255,176,142,0.5)]"
            style={{ transform: `translate(${dotX - 8}px, ${dotY - 8}px) scale(${mix(1, 1.6, Math.sin(send * Math.PI))})` }}
          />
        )}

        {/* 짧은 재생: 로고가 노트북 화면에 닿는 순간 빛 고리가 퍼지고 화면 가운데가 잠깐 밝아짐 */}
        {brief && ms > AUTO_B.logo - 60 && ms < AUTO_B.logo + 700 && (() => {
          const r = seg(ms, AUTO_B.logo - 60, AUTO_B.logo + 700)
          const out = 1 - (1 - r) ** 3
          return (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-24 w-24 rounded-full border-2 border-peach-300" style={{ transform: `translate(${sx - 48}px, ${sy - 48}px) scale(${mix(0.4, 4.2, out)})`, opacity: 0.8 * (1 - r) }} />
              <span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.35),rgba(255,176,142,0.15)_55%,transparent)]" style={{ transform: `translate(${sx - 128}px, ${sy - 128}px) scale(${mix(0.6, 1.6, out)})`, opacity: Math.sin(Math.PI * r) }} />
            </>
          )
        })()}

        {/* 건너뛰기 (재생 중에만, 아래 가운데) */}
        {phase === 'playing' && (
          <button
            type="button"
            onClick={skip}
            className={`absolute bottom-8 left-1/2 z-30 inline-flex h-10 -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/10 px-4 text-[14px] font-semibold text-white/85 ring-1 ring-white/20 backdrop-blur transition-colors hover:bg-white/20 hover:text-white motion-reduce:transition-none ${FOCUS} focus-visible:ring-offset-slate-950`}
          >
            건너뛰기
            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M3 3.5v9l6-4.5zM9 3.5v9l6-4.5z" /></svg>
          </button>
        )}

        {/* 로고 장면 (휴대폰 위에 겹침: 심볼이 휴대폰 화면 가운데로 줄어 들어감. 짧은 재생은 로고가 덩어리째 노트북 화면 로고 자리로) */}
        {brief
          ? ms < AUTO_B.logo + 450 && <BrandLayer w={w} h={h} load={seg(t, 0.1, T_AUTO)} tl={A(AUTO_B.snap)} exit={A(AUTO_B.exit)} to={{ x: sx, y: sy, size: SCREEN_MARK * fit.s }} into fade={seg(ms, AUTO_B.logo, AUTO_B.logo + 450)} />
          : ms < AUTO.exit[1] + 100 && <BrandLayer w={w} h={h} load={seg(t, 0.1, T_AUTO)} tl={A(AUTO.snap)} exit={A(AUTO.exit)} to={{ x: px, y: py, size: BOOT }} />}
      </div>
    </section>
  )
}

/** 단계 글: 지금 단계만 보이고, 바뀔 때 아래에서 올라옴 (지난 단계는 위로 빠짐). 아래 막대 네 칸을 누르면 그 단계로 */
const SWAP = 'transition-[translate,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none'

// 스크롤마다 다시 그리지 않게 memo (step 이 바뀔 때만)
const StepText = memo(function StepText({ step, go }) {
  return (
    <div>
      <div className="relative h-[232px]" aria-live="polite">
        {STORY.map((s, n) => (
          <div
            key={s.short}
            aria-hidden={n !== step}
            className="absolute inset-x-0 top-0 transition-[translate,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{ translate: n === step ? '0 0' : n < step ? '0 -56px' : '0 56px', opacity: n === step ? 1 : 0 }}
          >
            <p className="text-[16px] font-semibold tabular-nums text-indigo-700">{String(n + 1).padStart(2, '0')} / {String(STORY.length).padStart(2, '0')} · {s.short}</p>
            <p className="mt-3 whitespace-pre-line text-[32px] font-bold leading-[1.3] tracking-[-0.02em] text-slate-900">{s.t}</p>
            <p className="mt-3 text-[17px] leading-7 text-slate-600">{s.d}</p>
          </div>
        ))}
      </div>
      <ol className="mt-6 grid grid-cols-4 gap-2">
        {STORY.map((s, n) => (
          <li key={s.short}>
            <button type="button" onClick={() => go(n)} aria-current={n === step ? 'step' : undefined} className={`block w-full rounded-md pb-1 pt-2 text-left ${FOCUS}`}>
              <span className="block h-[3px] overflow-hidden rounded-full bg-slate-200">
                <span className={`block h-full origin-left rounded-full bg-indigo-600 transition-transform duration-500 ease-out motion-reduce:transition-none ${n <= step ? 'scale-x-100' : 'scale-x-0'}`} />
              </span>
              <span className={`mt-2 block text-[14px] font-semibold leading-5 transition-colors 2xl:whitespace-nowrap duration-300 ${n === step ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}>{s.short}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
})

// 장면마다 화면에서 볼 곳 하나만 또렷하게, 나머지는 옅게 (왼쪽 단계 글이 말하는 곳으로 눈이 가게)
//   1단계(화물 등록)는 화면 전체를 그대로 보여 줌 / 2단계 운송 경로 · 기사님 카드 / 3 · 4단계 진행 단계 줄 / 완료 = 완료 카드(나머지는 뒤로 흐림)
const SPOT = [null, 'map', 'map', 'now', 'now', 'now', null]
const dim = (f, area) => {
  const off = f != null && f !== area
  return { opacity: off ? 0.32 : 1, filter: off ? 'saturate(0.35)' : 'none', transition: 'opacity 500ms ease, filter 500ms ease' }
}

/** 노트북 안 화주 요청 상세 화면 (장면 k). 스크롤마다 다시 그리지 않게 memo */
const HowScreen = memo(function HowScreen({ k }) {
  const { data, now, note } = PHASES[k]
  const f = SPOT[k]
  return (
    <div className="overflow-hidden bg-white" style={{ height: SCREEN_H }}>
    {/* 16:10 화면을 채우도록 안의 앱 화면을 SCREEN_ZOOM 배로 (CSS zoom: 글자가 흐려지지 않게 다시 배치) */}
    <div className="flex flex-col" style={{ zoom: SCREEN_ZOOM, height: SCREEN_H / SCREEN_ZOOM }}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-200 pl-4 pr-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate text-[14px] font-medium text-slate-600">요청 상세 · 예시 화면</span>
        <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[14px] font-semibold text-slate-600">로그인 후 화면</span>
      </div>
      <div className="relative flex min-h-0 flex-1 bg-page">
        <div className="flex" style={dim(f, 'rail')}><OfficeRail count={notesUpTo(k)} /></div>
        <div className="min-w-0 flex-1 p-4">
          <div style={dim(f, 'top')}><DetailTop data={data} now={now} /></div>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_288px] items-stretch gap-4">
            <div className="grid content-start gap-3">
              <div style={dim(f, 'now')}><NowBox data={data} now={now} /></div>
              <div style={dim(f, 'times')}><TimesCard data={data} now={now} arriveMs={arriveOf(data)} late={false} delay={0} /></div>
            </div>
            <div className="grid" style={dim(f, 'map')}><ProgressMap data={data} reduce={false} driver={DRIVER} /></div>
          </div>
        </div>
        {/* 화주 알림 (종에 들어오는 알림 제목): 제목을 가리지 않게 화면 오른쪽 아래에 잠깐 떴다 사라짐 */}
        {note && (
          <div key={k} className="ln-peek absolute bottom-4 right-4 z-20 w-[260px] rounded-xl bg-white px-4 py-3 text-left shadow-[0_12px_32px_rgba(15,23,42,0.16)] ring-1 ring-slate-200">
            <p className="flex items-center gap-1.5 text-[14px] text-slate-600"><span className="h-2 w-2 rounded-full bg-indigo-600" />운송 상태 변경 · 방금</p>
            <p className="mt-0.5 text-[15px] font-bold leading-5 text-slate-900">{note}</p>
          </div>
        )}
        {k === LAST && <DoneCard data={data} now={now} />}
      </div>
    </div>
    </div>
  )
})

/**
 * 운송 완료 순간 노트북 화면 가운데에 크게: 원이 그려지고 체크가 그어짐 → 제목 · 한 줄(요청 상세 nowText 와 같은 글) · 요약 칩
 * 칩: 기사님 이름 · 운송비(요청할 때 본 금액 그대로, 요금 공식 값) — 예시 값
 */
function DoneCard({ data, now }) {
  const t = nowText(data, now, arriveOf(data), null)
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-white/45 backdrop-blur-[3px] motion-safe:animate-[done-fade_400ms_ease-out_both]">
      <div className="flex flex-col items-center rounded-[28px] bg-white px-14 pb-9 pt-10 text-center shadow-[0_30px_70px_-20px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/[0.06] motion-safe:animate-[done-pop_620ms_cubic-bezier(.2,1.4,.4,1)_120ms_both]">
        <svg viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
          <circle cx="40" cy="40" r="36" className="fill-emerald-50" />
          <circle cx="40" cy="40" r="34" fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-emerald-500 motion-safe:animate-[done-ring_700ms_ease-out_250ms_both]" pathLength="1" strokeDasharray="1" transform="rotate(-90 40 40)" />
          <path d="M26 41.5l9.5 9.5L55 31" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="stroke-emerald-600 motion-safe:animate-[done-check_380ms_ease-out_820ms_both]" pathLength="1" strokeDasharray="1" />
        </svg>
        <p className="mt-5 text-[28px] font-bold tracking-[-0.02em] text-slate-900">운송이 완료됐어요</p>
        <p className="mt-1.5 text-[16px] text-slate-600">{t.sub}</p>
        <div className="mt-6 flex items-center gap-2 text-[15px] motion-safe:animate-[co-up_400ms_ease-out_1000ms_both]">
          <span className="inline-flex h-9 items-center gap-2 rounded-full bg-slate-100 px-3.5 font-semibold text-slate-700">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-300 text-[12px] font-bold text-white">{DRIVER.driverName[0]}</span>
            {DRIVER.driverName} 기사님
          </span>
          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 font-semibold text-emerald-800">
            운송비 {num(FEE_1024)}원 · 요청 때 금액 그대로
          </span>
        </div>
      </div>
    </div>
  )
}

/** 휴대폰 · 태블릿 · 움직임 줄이기: 로고 띠 → 단계 글 네 개 → 완료 장면 */
function HowStatic() {
  const { data, now } = PHASES[LAST]
  return (
    <>
      <BrandStatic />
      <Stage id="how" className="bg-white">
        <p className={EYEBROW}>이용 방법</p>
        <h2 className={`${H2} mt-2`}>
          요청부터 도착까지,
          <br />
          이렇게 움직여요
        </h2>
        <ol className="mt-6 grid gap-5 lg:grid-cols-4">
          {STORY.map((s, n) => (
            <li key={s.short}>
              <p className="text-[15px] font-semibold tabular-nums text-indigo-700">{String(n + 1).padStart(2, '0')} · {s.short}</p>
              <p className="mt-1 whitespace-pre-line text-[20px] font-bold leading-7 text-slate-900">{s.t}</p>
              <p className="mt-1 text-[16px] leading-6 text-slate-600">{s.d}</p>
            </li>
          ))}
        </ol>
        <p className="sr-only">화주 요청 상세 예시: 요청 등록부터 완료 확인까지 단계마다 시각이 남는 모습. 이름과 번호는 예시예요.</p>
        <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]" aria-hidden="true">
          <MobileSteps data={data} now={now} />
          <ProgressMap data={data} reduce driver={DRIVER} />
        </div>
        <Link to="/signup?role=COMPANY" className={`${CTA} mt-6`}>화주로 시작하기</Link>
      </Stage>
    </>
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
function OfficeRail({ count }) {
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
