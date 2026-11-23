import { SHIPMENT_STATUS } from '../../utils/format'
import { PENDING_TONE, STATUS_TONE, useChangeCount } from './office'

/* 화주 사무용 작은 부품: 선 아이콘 · 상태 표시 · 건수 바뀜 (화주 홈 · 요청 목록) */

const PATH = {
  warn: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  check: 'M5 12l5 5L20 7',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L21 21',
  x: 'M6 6l12 12M18 6L6 18',
  bell: 'M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0',
  truck: 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
}
/** 선 아이콘 (2px · 둥근 끝). 장식이라 aria-hidden */
export function OfficeIcon({ name, size = 20, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATH[name]} />
    </svg>
  )
}

// 상태 6색은 office.js STATUS_TONE (상태마다 색 하나). 문제(red-700)는 긴급 · 상차 지남
const POP = 'motion-safe:animate-[co-pop_var(--co-d2)_var(--co-eo)_both]'
// 화주 칩 이름: ASSIGNED 는 탭 · 사이드바와 같은 "배차됨" (수락 전도 이 상태라 "완료"로 읽히지 않게). 나머지는 SHIPMENT_STATUS 그대로 (기사 화면 · 표는 그대로)
const CHIP_LABEL = { ASSIGNED: '배차됨' }

/** 상태: 옅은 색 바탕 + 점 + 색 글자. pop = 자동 확인으로 방금 바뀜 (0.92 → 1) */
// pending: 선정만 되고 기사님이 아직 수락 전인 ASSIGNED → "수락 대기"(주황). khm QA 의 PendingAcceptBadge 와 같은 뜻
export function StatusChip({ status, pending = false, pop = false }) {
  const tone = pending ? PENDING_TONE : STATUS_TONE[status] ?? STATUS_TONE.CANCELLED
  return (
    <span className={`inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[14px] font-semibold leading-5 ${tone.chip} ${pop ? POP : ''}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {pending ? '수락 대기' : CHIP_LABEL[status] ?? SHIPMENT_STATUS[status]?.label ?? status}
    </span>
  )
}

/**
 * 차량 제공 여부 (ggm: 회사 차량 제공 / 기사 차량 이용). 값이 없으면(예전 요청) 그리지 않음
 * 상태가 아니라서 상태 색을 쓰지 않음 (파랑은 배차됨 하나만): 회사 차량 = 흰 바탕 회색 테두리 + 트럭 16px, 기사 차량 = 옅은 회색
 */
export function ProvisionChip({ type }) {
  if (type !== 'COMPANY_PROVIDED' && type !== 'DRIVER_PROVIDED') return null
  const company = type === 'COMPANY_PROVIDED'
  return (
    <span className={`inline-flex h-[22px] shrink-0 items-center gap-1 rounded px-1.5 text-[14px] font-semibold leading-5 ${company ? 'border border-gray-300 bg-white text-gray-800' : 'bg-gray-100 text-gray-600'}`}>
      {company && <OfficeIcon name="truck" size={16} />}
      {company ? '회사 차량 제공' : '기사 차량 이용'}
    </span>
  )
}

/** 긴급 표시 (옅은 빨강 바탕) */
export function UrgentChip() {
  return <span className="inline-flex h-[22px] shrink-0 items-center rounded px-1.5 text-[14px] font-semibold leading-5 bg-red-50 text-red-700">긴급</span>
}

/**
 * 숫자가 바뀌면 그 숫자만 6px 아래에서 올라옴 (200ms). 처음 그릴 때는 가만히
 */
export function Tick({ value, children }) {
  const n = useChangeCount(value)
  return (
    <span key={n} className={`inline-block ${n ? 'motion-safe:animate-[co-tick_var(--co-d2)_var(--co-eo)_both]' : ''}`}>
      {children ?? value}
    </span>
  )
}

/** 글자가 바뀌면 4px 아래에서 올라오며 바뀜 (200ms, 요청 상세 제목 · 설명 · 시각). 처음 그릴 때는 가만히 */
export function Swap({ value, children, className = 'inline-block' }) {
  const n = useChangeCount(value)
  return (
    <span key={n} className={`${className} ${n ? 'motion-safe:animate-[co-swap_var(--co-d2)_var(--co-eo)_both]' : ''}`}>
      {children ?? value}
    </span>
  )
}

/** 차 번호판 (사무용: 흰 바탕 회색 테두리) */
export function PlateChip({ number }) {
  return <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded border border-gray-300 bg-white px-1.5 text-[14px] font-semibold tabular-nums text-gray-800">{number}</span>
}

/** 판 머리: 제목(16px) + 오른쪽 */
export function CardHead({ id, title, right, headRef }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pt-3.5">
      <h2 id={id} ref={headRef} tabIndex={headRef ? -1 : undefined} className={`text-[16px] font-bold leading-6 text-gray-900 ${headRef ? 'rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2' : ''}`}>{title}</h2>
      {right}
    </div>
  )
}
