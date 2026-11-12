import { useId, useRef, useState } from 'react'
import { acceptAssignment, rejectAssignment } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button } from '../common/ui'
import { useConfirm } from '../common/useConfirm'
import { useReason } from '../common/useReason'
import { dateTime, won } from '../../utils/format'

/*
 * 기사: 수락 대기(PENDING) 배차의 [배차 수락] [거절] (P3-5). 진행 중 · 내 지원 · 요청 상세 세 곳이 같이 씀
 * - 수락: 확인 판(경로 · 상차 · 차량 · 운송비) → acceptAssignment → onDone('accepted')
 *   400 · 403 (상차 지남 · 면허 만료 · 진행 중 3건 등, 배차는 PENDING 그대로) → 버튼 아래 한 줄, 버튼은 그대로 (고치거나 거절할 수 있게)
 *   409 (이미 수락 대기 아님) · 404 (내 배차 아님) → onDone('stale', 문구) → 부르는 쪽이 다시 불러옴
 * - 거절: 사유 판(필수 · 500자) 안에서 rejectAssignment → onDone('rejected')
 *   판 안에서 409 · 404 가 나면 문구는 판 안에 보이고, 판을 닫을 때 onDone('stale', 문구)
 * - layout: inline(목록 · 카드, 높이 44px, 휴대폰은 두 칸 꽉) / full(PC 판, 두 칸 꽉, 48px) / bar(휴대폰 아래 바, 두 칸, 48px)
 * - name: 목록에서 버튼 이름을 구분하는 말 (예: 경로) → "경기 이천시 → 서울 강남구 배차 수락"
 * - onBusy(true|false): 확인 · 사유 판이 열려 있거나 보내는 동안 true (부르는 쪽 자동 새로고침을 쉬게)
 * - 버튼은 disabled 를 쓰지 않음 (처리 중엔 busy) → 포커스가 버튼에 남음
 */
const STALE = [404, 409]

export default function AssignmentDecision({ assignmentId, summary = {}, onDone, onBusy, layout = 'inline', name }) {
  const [confirm, confirmDialog] = useConfirm()
  const [askReason, reasonDialog] = useReason()
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState('')
  const workingRef = useRef(false) // 두 번 누름 · 수락 중 거절 막기
  const errId = useId()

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
    rows.push(['운송비', won(summary.fare)])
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

  const big = layout !== 'inline'
  const h = big ? 'h-12' : 'h-11'
  const wrap = layout === 'inline' ? 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end'
    : layout === 'full' ? 'mt-4 grid grid-cols-2 gap-2'
    : 'grid flex-1 grid-cols-2 gap-2'
  const label = (s) => (name ? `${name} ${s}` : undefined)

  return (
    <div className={layout === 'bar' ? 'min-w-0 flex-1' : layout === 'inline' ? 'w-full sm:w-auto' : ''}>
      {confirmDialog}
      {reasonDialog}
      <div className={wrap}>
        <Button
          size={big ? 'lg' : 'md'}
          className={`${h} ${big ? 'text-[16px]' : 'px-5 text-[15px]'}`}
          onClick={onAccept}
          busy={accepting}
          aria-label={label('배차 수락')}
          aria-describedby={error ? errId : undefined}
        >
          {accepting ? '수락 중…' : '배차 수락'}
        </Button>
        <Button
          variant="outline"
          size={big ? 'lg' : 'md'}
          className={`${h} ${big ? 'text-[16px]' : 'px-5 text-[15px]'}`}
          onClick={onReject}
          aria-disabled={accepting || undefined}
          aria-label={label('배차 거절')}
        >
          거절
        </Button>
      </div>
      {/* 수락 조건 실패 (400 · 403): 버튼은 그대로 두고 아래 한 줄 */}
      <Alert live className={`mt-2 ${layout === 'bar' ? '' : 'sm:justify-end'}`}>
        {error && <span id={errId} className={layout === 'bar' ? 'line-clamp-2' : undefined} title={layout === 'bar' ? error : undefined}>{error}</span>}
      </Alert>
    </div>
  )
}
