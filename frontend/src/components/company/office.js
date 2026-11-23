import { useState } from 'react'
import { FOCUS } from '../common/ui'
import { SHIPMENT_STATUS } from '../../utils/format'

/*
 * 화주 "사무용" 겉모양 (3차 시안 화주홈목록 9번 · 10번). 화주 홈 · 요청 목록에서만 씀
 * 옅은 회색 1px 선 · 판 모서리 12 · 버튼 8 · 아주 옅은 그림자 · 굵기 500~700 · 가장 작은 글자 14px
 * 회색 글자는 gray-600(#4A5565) 이 기본, 그보다 옅은 회색은 쓰지 않음 (대비 4.5:1 이상)
 * 누르는 곳 40px, 주 버튼 44px. 움직임 시간 · 곡선은 index.css 의 --co-* 변수
 */
export const CARD = 'rounded-xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]'

// 색만 바뀌는 곳 (마우스 올림 · 누름): 120ms. 움직임 줄이기면 0
export const EASE_COLOR = 'transition-[background-color,border-color,color,box-shadow,translate] duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none'

const BTN = `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border font-semibold ${EASE_COLOR} motion-safe:active:translate-y-px aria-busy:cursor-progress ${FOCUS}`
const VARIANT = {
  outline: 'border-gray-300 bg-white text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-gray-50',
  primary: 'border-indigo-700 bg-indigo-700 text-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-indigo-800 hover:bg-indigo-800',
  danger: 'border-red-300 bg-white text-red-700 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-red-50',
  // 잠긴 [운송 요청하기] (인증 전 · 본인인증만 풀림): 회색 + 자물쇠. 사이드바 · 서랍 · 홈 · 목록 머리가 같이 씀
  locked: 'border-gray-200 bg-gray-100 text-gray-600 hover:bg-gray-200',
}
const SIZE = { md: 'h-10 px-3.5 text-[15px]', lg: 'h-11 px-[18px] text-[15px]' }

/*
 * 화주 상태 6색 (3차 시안 화주틀 0번). 상태마다 색 하나 — 화주 화면(칩 · 사이드바 점 · 건수 · 할 일 줄)은 모두 여기서
 * dot = 8px 점(사이드바) · 칩 안 점, chip = 칩 바탕 / 글자 (글자 대비 4.5:1 이상)
 * 빨강은 경고(상차 지남 · 긴급)에만. "수락 대기"(ASSIGNED + 수락 전)는 PENDING_TONE(주황)
 * 기사 화면의 5색(tripStyle TONE)과는 따로
 */
export const STATUS_TONE = {
  REQUESTED: { dot: 'bg-amber-600', chip: 'bg-amber-50 text-amber-800' },
  ASSIGNED: { dot: 'bg-blue-600', chip: 'bg-blue-50 text-blue-700' },
  PICKED_UP: { dot: 'bg-cyan-600', chip: 'bg-cyan-50 text-cyan-800' },
  DELIVERED: { dot: 'bg-violet-600', chip: 'bg-violet-50 text-violet-700' },
  COMPLETED: { dot: 'bg-green-600', chip: 'bg-green-50 text-green-800' },
  CANCELLED: { dot: 'bg-gray-400', chip: 'bg-gray-100 text-gray-600' },
}
export const PENDING_TONE = STATUS_TONE.REQUESTED
// 화주 칩 이름: ASSIGNED 는 탭 · 사이드바와 같은 "배차됨" (수락 전도 이 상태라 "완료"로 읽히지 않게). 나머지는 SHIPMENT_STATUS 그대로 (기사 화면 · 표는 그대로)
const CHIP_LABEL = { ASSIGNED: '배차됨' }
/** 상태 칩 · 날짜 띠 접힘 요약이 같이 쓰는 이름. pending = ASSIGNED + 수락 전 → "수락 대기" */
export const statusLabel = (status, pending = false) => (pending ? '수락 대기' : CHIP_LABEL[status] ?? SHIPMENT_STATUS[status]?.label ?? status)
// 하차 완료 글자색 (홈 할 일 줄 · 목록 상태 아래 줄)
export const DELIVERED_TEXT = 'text-violet-700'

/** 사무용 버튼 클래스 (<button> · <Link> 같이) */
export const officeBtn = (variant = 'outline', size = 'md') => `${BTN} ${SIZE[size]} ${VARIANT[variant]}`

// 화면을 처음 열 때 한 번: 판마다 50ms 차이로 8px 올라옴 (최대 4개). 자동 확인 때는 판이 그대로라 다시 안 함
export const ENTER = 'motion-safe:animate-[co-up_var(--co-d3)_var(--co-eo)_both]'
export const enterDelay = (i) => ({ animationDelay: `${Math.min(i, 3) * 50}ms` })

/**
 * 값이 바뀐 횟수 (처음 0). 바뀐 순간을 그리는 중에 알아냄 — effect 안 setState 대신 React 가 권하는 "이전 값 state" 방식
 * 쓰는 곳: key={n} + n 이 0 이 아닐 때만 움직임 class → 처음 그릴 때는 가만히, 바뀔 때만 한 번
 */
export function useChangeCount(value) {
  const [prev, setPrev] = useState(value)
  const [n, setN] = useState(0)
  if (prev !== value) {
    setPrev(value)
    setN(n + 1)
  }
  return n
}

/** 서버 403 문구가 '회사 인증 전' 사유인지 (소속 기사: 회사 인증이 끝난 뒤에… · 회사 차량: 회사 인증 후…) → [인증 정보 보기] 링크 */
export const needsCompanyVerify = (message) => /회사 인증/.test(message ?? '')

// 오류 칸(aria-invalid → bg-rose-50) 안 placeholder 는 공통 slate-500 이면 4.3:1 → 감싸는 곳에 붙여 gray-600 으로 (공통 Input · Textarea 는 그대로)
export const INVALID_PLACEHOLDER = '[&_[aria-invalid=true]]:placeholder:text-gray-600'
