import { useEffect, useId, useRef, useState } from 'react'
import { acceptAssignment, rejectAssignment } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS } from '../common/ui'
import { useConfirm } from '../common/useConfirm'
import { useReason } from '../common/useReason'
import { dateTime, deadlinePassed, toMs, untilText, won } from '../../utils/format'

/*
 * 기사: 수락 대기(PENDING) 배차의 [배차 수락] [거절] (P3-5). 진행 중 · 내 지원 · 요청 상세 세 곳이 같이 씀
 * - 수락: 확인 판(경로 · 상차 · 차량 · 운송비) → acceptAssignment → onDone('accepted')
 *   400 · 403 (상차 지남 · 면허 만료 · 진행 중 3건 등, 배차는 PENDING 그대로) → 버튼 아래 한 줄, 버튼은 그대로 (고치거나 거절할 수 있게)
 *   409 (이미 수락 대기 아님) · 404 (내 배차 아님) → onDone('stale', 문구) → 부르는 쪽이 다시 불러옴
 * - 거절: 사유 판(필수 · 500자) 안에서 rejectAssignment → onDone('rejected')
 *   판 안에서 409 · 404 가 나면 문구는 판 안에 보이고, 판을 닫을 때 onDone('stale', 문구)
 * - layout: inline(목록 · 카드, 높이 44px, 휴대폰은 두 칸 꽉) / full(PC 판, 두 칸 꽉, 48px) / bar(휴대폰 아래 바, 두 칸, 48px)
 *           row(기사 운송 줄 · 내 지원: 48px 네모 [거절][배차 수락], 기한 줄은 화면 낭독기용)
 *           panel(기사 요청 상세 지원 판 · 아래 바: 56px 네모 [거절][배차 수락], 기한 줄 보임) — 모양만 다르고 동작은 같음
 *           stack(기사 운송 줄 버튼 칸 · 내 지원: row 와 같은 48px 네모, 칸 폭 전체를 반반 [거절 | 배차 수락], 기한 줄은 화면 낭독기용)
 *             바깥 칸에 data-trip-pair → TripRow 버튼 칸이 "두 개 한 쌍"으로 보고 휴대폰 두 칸 격자에서 한 줄을 다 줌 (받은 제안 TripPair 와 같은 모양)
 * - name: 목록에서 버튼 이름을 구분하는 말 (예: 경로) → "경기 이천시 → 서울 강남구 배차 수락"
 * - onBusy(true|false): 확인 · 사유 판이 열려 있거나 보내는 동안 true (부르는 쪽 자동 새로고침을 쉬게)
 * - 처리 중엔 disabled 가 아니라 busy → 포커스가 버튼에 남음
 * - deadline(응답 기한, 10번 #16): 버튼 위 한 줄 "오늘 14:30까지 수락해 주세요" (카운트다운 없음).
 *   기한이 지났는데 아직 자동 만료 전이면 두 버튼 disabled(공통 비활성 모양) + 같은 자리에 이유 "수락 기한이 지났어요" (design.md 3.5)
 *   열어 둔 채 기한을 넘기면 그때 한 번 다시 그림
 */
const STALE = [404, 409]
const DAY_MS = 86400000

export default function AssignmentDecision({ assignmentId, summary = {}, deadline, onDone, onBusy, layout = 'inline', name }) {
  // row · panel(기사 화면 네모 모양): 확인 · 사유 판 · 오류 줄도 기사 화면 모양(tone="console", 작은모양_통일 규칙 9 · 11)
  const tone = layout === 'row' || layout === 'panel' || layout === 'stack' ? 'console' : undefined
  const [confirm, confirmDialog] = useConfirm({ tone })
  const [askReason, reasonDialog] = useReason({ tone })
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState('')
  const workingRef = useRef(false) // 두 번 누름 · 수락 중 거절 막기
  const errId = useId()
  const lineId = useId()
  const [now, setNow] = useState(() => Date.now())
  // 기한이 지나는 순간(그 분이 끝날 때) 한 번만 다시 그림. 하루보다 먼 기한은 기다리지 않음
  useEffect(() => {
    const at = toMs(deadline)
    if (at == null) return undefined
    const wait = at + 60000 - Date.now()
    if (wait > DAY_MS) return undefined
    const id = setTimeout(() => setNow(Date.now()), Math.max(0, wait) + 50)
    return () => clearTimeout(id)
  }, [deadline])
  const passed = deadline ? deadlinePassed(deadline, now) : false

  const begin = () => {
    if (workingRef.current) return false
    workingRef.current = true
    onBusy?.(true)
    return true
  }
  const end = () => {
    workingRef.current = false
    onBusy?.(false)
  }

  const onAccept = async () => {
    if (!begin()) return
    const rows = [['경로', summary.route ?? '-'], ['상차', dateTime(summary.pickupAt)]]
    if (summary.plateNumber) rows.push(['차량', summary.plateNumber])
    rows.push(['받는 금액', won(summary.fare)])
    const ok = await confirm({
      title: '배차를 수락할까요?',
      desc: '수락하면 진행 중으로 옮겨져요. 출발 전까지는 취소할 수 있어요.',
      rows,
      okLabel: '배차 수락',
    })
    if (!ok) { end(); return }
    setAccepting(true)
    setError('')
    let result = null
    let msg = ''
    try {
      await acceptAssignment(assignmentId)
      result = 'accepted'
    } catch (err) {
      msg = errorMessage(err)
      if (STALE.includes(err?.response?.status)) result = 'stale'
    }
    setAccepting(false)
    end()
    if (result) onDone?.(result, msg)
    else setError(msg)
  }

  const onReject = async () => {
    if (!begin()) return
    setError('')
    let staleMsg = ''
    const res = await askReason({
      title: '배차를 거절할까요?',
      desc: '화주에게 사유가 전달되고 요청은 다른 기사님께 다시 열려요.',
      label: '거절 사유',
      placeholder: '예: 상차 시각에 맞춰 갈 수 없어요',
      okLabel: '거절하기',
      danger: true,
      onSubmit: async (reason) => {
        try {
          return await rejectAssignment(assignmentId, reason)
        } catch (err) {
          if (STALE.includes(err?.response?.status)) staleMsg = errorMessage(err)
          throw err // 문구는 판 안에 보임
        }
      },
    })
    end()
    if (res) onDone?.('rejected')
    else if (staleMsg) onDone?.('stale', staleMsg)
  }

  const row = layout === 'row'
  // panel(기사 요청 상세 지원 판 · 아래 바): 모양만 다름 — 56px 네모 버튼 [거절][배차 수락] (1 : 1.4), 기한 줄은 보이게 (1시간 안 · 지남 = red-700 900)
  const panel = layout === 'panel'
  const stack = layout === 'stack'
  const square = row || panel || stack
  const big = layout !== 'inline'
  const h = big ? 'h-12' : 'h-11'
  const wrap = row ? 'flex gap-2 sm:justify-end'
    : stack ? 'grid grid-cols-2 gap-2'
    : panel ? 'grid grid-cols-[1fr_1.4fr] gap-2'
    : layout === 'inline' ? 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end'
    : layout === 'full' ? `${deadline ? '' : 'mt-4 '}grid grid-cols-2 gap-2`
    : 'grid flex-1 grid-cols-2 gap-2'
  const lineClass = layout === 'inline' ? 'mb-2 sm:text-right' : layout === 'full' ? 'mb-2 mt-4' : 'mb-1 truncate'
  const label = (s) => (name ? `${name} ${s}` : undefined)
  const describedBy = [deadline && lineId, error && errId].filter(Boolean).join(' ') || undefined
  // row: 모양만 다름 — 48px 네모 버튼, 순서 [거절][배차 수락], 기한 줄은 화면 낭독기용으로만 (줄의 부가 정보 칸이 눈으로 보여 줌)
  const Btn = square ? RowButton : Button
  const look = (primary) => (panel
    ? { className: primary ? PANEL_PRIMARY : PANEL_SECONDARY }
    : row
    ? { className: primary ? ROW_PRIMARY : ROW_SECONDARY }
    : stack
    ? { className: `${primary ? ROW_PRIMARY : ROW_SECONDARY} w-full` }
    : { variant: primary ? 'primary' : 'outline', size: big ? 'lg' : 'md', className: `${h} ${big ? 'text-[16px]' : 'px-5 text-[15px]'}` })
  const acceptBtn = (
    <Btn
      key="accept"
      {...look(true)}
      onClick={onAccept}
      busy={accepting}
      disabled={passed}
      aria-label={label('배차 수락')}
      aria-describedby={describedBy}
    >
      {accepting ? '수락 중…' : '배차 수락'}
    </Btn>
  )
  const rejectBtn = (
    <Btn
      key="reject"
      {...look(false)}
      onClick={onReject}
      disabled={passed}
      aria-disabled={accepting || undefined}
      aria-label={label('배차 거절')}
      aria-describedby={deadline ? lineId : undefined}
    >
      거절
    </Btn>
  )

  return (
    <div data-trip-pair={stack || undefined} className={row ? 'flex min-w-0 flex-col max-sm:flex-1' : layout === 'bar' ? 'min-w-0 flex-1' : layout === 'inline' ? 'w-full sm:w-auto' : panel || stack ? 'min-w-0' : ''}>
      {confirmDialog}
      {reasonDialog}
      {/* 응답 기한 한 줄 (지났으면 버튼을 누를 수 없는 이유) */}
      {deadline && (
        <p id={lineId} className={row || stack ? 'sr-only' : panel ? `mb-2 text-[16px] leading-6 tabular-nums ${soonDue(deadline, now) ? 'font-black text-red-700' : 'font-bold text-neutral-900'}` : `${lineClass} text-[15px] tabular-nums text-slate-600`}>
          {passed ? '수락 기한이 지났어요' : `${untilText(deadline)}까지 수락해 주세요`}
        </p>
      )}
      <div className={wrap}>
        {square ? [rejectBtn, acceptBtn] : [acceptBtn, rejectBtn]}
      </div>
      {/* 수락 조건 실패 (400 · 403): 버튼은 그대로 두고 아래 한 줄 */}
      <Alert live tone={tone} className={`mt-2 ${layout === 'bar' || panel || stack ? '' : 'sm:justify-end'}`}>
        {error && <span id={errId} className={layout === 'bar' || panel ? 'line-clamp-2' : undefined} title={layout === 'bar' || panel ? error : undefined}>{error}</span>}
      </Alert>
    </div>
  )
}

// layout="row" 버튼: ui.jsx Button 과 같은 busy 규칙 (색 · 포커스 그대로, 클릭만 막음 + aria-busy · aria-disabled)
const ROW_BTN = `inline-flex h-12 min-w-24 shrink-0 items-center justify-center whitespace-nowrap rounded-none px-4 text-[16px] font-extrabold leading-6 transition-colors motion-reduce:transition-none max-sm:flex-1 disabled:cursor-not-allowed aria-busy:cursor-progress ${FOCUS}`
const ROW_PRIMARY = `${ROW_BTN} bg-neutral-900 text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-600 disabled:hover:bg-neutral-300`
const ROW_SECONDARY = `${ROW_BTN} border-2 border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-500 disabled:hover:bg-white`
// layout="panel" 버튼: 56px · 18px 900, 칸 폭 전체 (휴대폰 아래 바에서도 같은 모양)
const PANEL_BTN = `inline-flex h-14 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-none px-3 text-[18px] font-black leading-6 transition-colors motion-reduce:transition-none disabled:cursor-not-allowed aria-busy:cursor-progress ${FOCUS}`
const PANEL_PRIMARY = `${PANEL_BTN} bg-neutral-900 text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-600 disabled:hover:bg-neutral-200`
const PANEL_SECONDARY = `${PANEL_BTN} border-2 border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-600 disabled:hover:bg-white`
// 응답 기한이 1시간 안이거나 지남 (trip-row dueClass 와 같은 기준)
const soonDue = (at, now) => {
  const t = toMs(at)
  return t != null && t - now < 3600000
}
function RowButton({ busy = false, onClick, ...props }) {
  return <button type="button" aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={busy ? (e) => e.preventDefault() : onClick} {...props} />
}
