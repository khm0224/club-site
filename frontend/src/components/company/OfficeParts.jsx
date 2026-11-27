import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { PENDING_TONE, STATUS_TONE, needsCompanyVerify, officeBtn, statusLabel, useChangeCount } from './office'
import { NOTE_SUB } from './request-form/formStyles'
import { urgentChipsOf } from '../../utils/recruitment'

/* 화주 사무용 작은 부품: 선 아이콘 · 상태 표시 · 건수 바뀜 (화주 홈 · 요청 목록) */

const PATH = {
  warn: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  check: 'M5 12l5 5L20 7',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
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
// 칩 이름은 office.js statusLabel (날짜 띠 접힘 요약과 같은 이름)

/** 상태: 옅은 색 바탕 + 점 + 색 글자. pop = 자동 확인으로 방금 바뀜 (0.92 → 1) */
// pending: 선정만 되고 기사님이 아직 수락 전인 ASSIGNED → "수락 대기"(주황). khm QA 의 PendingAcceptBadge 와 같은 뜻
// awaitPay(fee 브랜치): 선불 입금 확인 전 → 아직 모집 전이라 '배차 대기' 대신 '입금 대기' (수락 대기와 같은 주황)
export function StatusChip({ status, pending = false, pop = false, awaitPay = false }) {
  const tone = pending || awaitPay ? PENDING_TONE : STATUS_TONE[status] ?? STATUS_TONE.CANCELLED
  return (
    <span className={`inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[14px] font-semibold leading-5 ${tone.chip} ${pop ? POP : ''}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {awaitPay ? '입금 대기' : statusLabel(status, pending)}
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

/**
 * 긴급 표시 (목록 한 줄 · 묶음 · 요청 상세 머리). 줄마다 자동(배차 대기 + 상차 12시간 안) · 할증을 따로 봄 (utils/recruitment urgentChipsOf)
 * 긴급 모집 = 옅은 빨강 (아직 기사를 못 구함) · 할증 = 회색 (고른 옵션). now = 화면의 1분 시계
 */
const URGENT_TONE = { red: 'bg-red-50 text-red-700', neutral: 'bg-gray-100 text-gray-700' }
export function UrgentChips({ rows, now }) {
  return urgentChipsOf(rows, now).map((c) => (
    <span key={c.label} className={`inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded px-1.5 text-[14px] font-semibold leading-5 ${URGENT_TONE[c.tone]}`}>{c.label}</span>
  ))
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

/** 시각이 자동 계산인지 직접 지정인지 (이름표 · 값 옆 회색 꼬리표, 14px). 운송 요청 등록 예정 시각 · 반납 기한 · 요청 상세 예상 하차 */
export function TimeSourceTag({ children }) {
  return <span className="ml-1.5 inline-flex h-[22px] items-center rounded bg-gray-100 px-1.5 align-middle text-[14px] font-semibold leading-5 text-gray-700">{children}</span>
}

/** 차 번호판 (사무용: 흰 바탕 회색 테두리) */
export function PlateChip({ number }) {
  return <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded border border-gray-300 bg-white px-1.5 text-[14px] font-semibold tabular-nums text-gray-800">{number}</span>
}

/**
 * 영업용 화물차 노란 번호판 (회사 차량 목록 · 선택 옵션). 노란 바탕 + 검은 글자(대비 12:1) + 양 끝 고정 나사
 * PlateChip(흰 칩)은 다른 화면에서 그대로 씀
 */
export function TruckPlate({ number }) {
  return (
    <span className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-yellow-400 px-2 text-[16px] font-extrabold tracking-[0.02em] text-gray-950 tabular-nums shadow-[inset_0_-2px_0_rgba(0,0,0,0.10)] ring-1 ring-inset ring-yellow-700/50">
      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-yellow-800/50" />
      {number}
      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-yellow-800/50" />
    </span>
  )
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

// ===== 안내 한 줄 (운송 요청 등록에서 옮김 · 모양 그대로) =====

/** 안내 문장 안의 핵심 사실 (대수 · 금액 · 시각 · km · kg · 차량). 기본 gray-900, 색이 있는 안내 판 안에서는 그 판의 글자색 */
export function Key({ children }) {
  return <b className="font-semibold tabular-nums text-gray-900">{children}</b>
}

// 안내 줄 앞 그림 (장식이라 aria-hidden). 판 색마다 모양이 달라 색만으로 알리지 않음: 안내 i · 주의 세모 · 오류 팔각
const NOTICE_PATH = {
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8v.01',
  warn: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  error: 'M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3zM12 8v4.5M12 16v.01',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3 2',
  truck: 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
}
// tone 없음 = 상태 안내(판 없음) · warn = 주의(옅은 주황 판) · error = 오류(옅은 분홍 판) · info = 페이지 맨 위 할 일 안내(옅은 남색 판, 불러온 요청 한 곳)
const NOTICE_TONE = {
  plain: { box: 'text-gray-800', icon: 'text-gray-600', sub: NOTE_SUB, glyph: 'info' },
  warn: { box: 'rounded-lg bg-amber-50 px-3 py-2.5 text-amber-800 [&_b]:text-inherit', icon: '', sub: 'text-[14px] leading-5', glyph: 'warn' },
  error: { box: 'rounded-lg bg-rose-50 px-3 py-2.5 text-rose-700 [&_b]:text-inherit', icon: '', sub: 'text-[14px] leading-5', glyph: 'error' },
  info: { box: 'rounded-lg bg-indigo-50 px-4 py-3 text-indigo-900 [&_b]:text-inherit', icon: '', sub: 'text-[15px] leading-6', glyph: 'info' },
}

/**
 * 따로 서 있는 상태 · 주의 · 오류 안내 한 줄 (+ 둘째 줄 detail: 이유나 다음 할 일, 해당할 때만)
 * icon: 상태 안내의 그림만 바꿈 (clock · truck · pin). 주의 · 오류 · info 는 판 모양 그림 고정
 * action: 같은 판 오른쪽 버튼 (다시 조회). 좁으면 아래 줄로
 * role · id · data-field · tabIndex 는 글자 묶음에 그대로 붙임 (원래 붙어 있던 곳과 같은 범위 · live 영역을 새로 만들지 않음)
 */
export function Notice({ tone = 'plain', icon, detail, action, className = '', children, ...rest }) {
  if (!children) return null
  const t = NOTICE_TONE[tone]
  // span 으로만 짬: 고르는 카드(label) 안에도 들어가서 (block · flex 로 줄을 나눔)
  return (
    <span className={`text-[15px] leading-6 ${t.box} ${action ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2' : 'block'} ${className}`}>
      <span className="flex min-w-0 items-start gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-indigo-600" {...rest}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`mt-[3px] shrink-0 ${t.icon}`}><path d={NOTICE_PATH[tone === 'plain' ? icon ?? 'info' : t.glyph]} /></svg>
        <span className="block min-w-0">
          <span className="block">{children}</span>
          {detail && <span className={`mt-0.5 block ${t.sub}`}>{detail}</span>}
        </span>
      </span>
      {action}
    </span>
  )
}

// ===== 화주 회사 화면 (회사 정보 · 소속 기사 · 회사 차량) =====

/**
 * 화면 머리: 제목 24px + 건수(16px gray-600) · 설명 15px · 오른쪽 버튼. 요청 목록 머리와 같은 모양
 * back: 위에 붙는 "‹ 목록" 링크 { to, label }. note: 설명 아래 14px 둘째 줄. headingRef: 알림을 닫을 때 포커스를 돌려받는 제목
 */
export function OfficeHead({ title, count, desc, note, right, back, headingRef, className = '', style }) {
  return (
    <header className={className} style={style}>
      {back && (
        <Link to={back.to} className={`-ml-1 mb-2 inline-flex min-h-10 items-center gap-1 rounded-md pl-0.5 pr-2 text-[15px] font-semibold text-gray-700 hover:text-gray-900 ${FOCUS}`}>
          <OfficeIcon name="left" size={18} />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={`flex flex-wrap items-baseline gap-x-3 rounded-md text-[24px] font-bold leading-8 text-gray-900 ${FOCUS}`}>
            {title}
            {/* leading-none: 건수가 들어와도 제목 줄 높이가 그대로 (요청 목록 머리와 같음) */}
            {count != null && <span className="text-[16px] font-semibold leading-none tabular-nums text-gray-600">{count}</span>}
          </h1>
          {desc && <p className="mt-1 text-[15px] leading-6 text-gray-600">{desc}</p>}
          {note && <p className="mt-0.5 text-[14px] leading-5 text-gray-600">{note}</p>}
        </div>
        {right}
      </div>
    </header>
  )
}

/**
 * 차량 · 기사 상태 표시. 운송 상태 6색은 운송에만 쓰므로 여기는 회색 하나
 * attention: 화주가 할 일이 있는 상태(미승인 차량 · 승인 대기 기사)만 주황 글자
 */
export function NeutralChip({ attention = false, children }) {
  return (
    <span className={`inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-md bg-gray-100 px-2 text-[14px] font-semibold leading-5 ${attention ? 'text-amber-800' : 'text-gray-700'}`}>
      {children}
    </span>
  )
}

/** 이름표 · 값 줄 묶음 (dl). 판 폭 560 이상이면 한 줄, 좁으면 이름표 위 · 값 아래. rows: [[label, value], …] */
export function LabelValueList({ rows, className = '' }) {
  return (
    <div className={`@container ${className}`}>
      <dl className="divide-y divide-gray-100">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-0.5 py-3.5 @min-[560px]:gap-4 @min-[560px]:grid-cols-[160px_minmax(0,1fr)]">
            <dt className="text-[14px] font-medium leading-6 text-gray-600">{label}</dt>
            <dd className="min-w-0 break-words text-[16px] font-semibold leading-6 text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * 이 화면을 못 쓰는 사유 (서버 403 문구) + [다시 불러오기] · 회사 인증 문구면 [인증 정보 보기]
 * onRetry 없으면 버튼 없음. busy: 다시 불러오는 중
 */
export function BlockedNotice({ message, onRetry, busy = false }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Notice tone="error">{message}</Notice>
      {(onRetry || needsCompanyVerify(message)) && <div className="flex flex-wrap gap-2">
        {onRetry && <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : onRetry} className={officeBtn('outline')}>{busy ? '불러오는 중…' : '다시 불러오기'}</button>}
        {needsCompanyVerify(message) && <Link to="/company/verify" className={officeBtn('outline')}>인증 정보 보기</Link>}
      </div>}
    </div>
  )
}
