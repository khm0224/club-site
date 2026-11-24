import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Textarea } from '../common/ui'
import { errorMessage } from '../../api/axios'
import { replyAppeal } from '../../api/reportApi'
import { INVALID_PLACEHOLDER } from '../company/office'
import RadioList from './RadioList'

/*
 * 이의 제기에 답하는 판 (관리자 제재 목록에서): 유지 / 취소 + 당사자에게 보일 답글
 * POST /api/admin/sanctions/{id}/appeal-reply. 답은 한 번뿐이라 보내기 전에 한 번 더 말해 줌. 성공하면 갱신된 제재 1건으로 닫힘
 * 겉모양: 사무용 (판 skin="office" · 칸 skin="office"). 이의 글은 판 안 판 없이 위아래 1px 선 사이 이름표 + 한 단락
 */
const DECISIONS = [
  { value: 'UPHOLD', label: '제재를 유지해요', desc: '이의를 받아들이지 않아요.' },
  { value: 'REVOKE', label: '제재를 취소해요', desc: '이의를 받아들여 제재도 함께 취소돼요.' },
]
const REPLY_MAX = 1000

export default function AppealReplyDialog({ sanction, onClose }) {
  const [decision, setDecision] = useState('')
  const [reply, setReply] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const firstRef = useRef(null)
  const replyRef = useRef(null)
  const countId = useId()

  const trimmed = reply.trim()
  const decisionError = decision ? '' : '유지할지 취소할지 골라 주세요.'
  const replyError = !trimmed ? '당사자에게 보여 줄 답글을 적어 주세요.' : trimmed.length > REPLY_MAX ? `${REPLY_MAX}자까지 쓸 수 있어요.` : ''

  const submit = async () => {
    setTouched(true)
    if (decisionError) { firstRef.current?.focus(); return }
    if (replyError) { replyRef.current?.focus(); return }
    setServerError('')
    setBusy(true)
    try {
      const res = await replyAppeal(sanction.sanctionId, decision, trimmed)
      onClose(res.data ?? true)
    } catch (err) {
      setServerError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <DialogFrame title="이의 제기에 답하기" desc="답은 한 번만 할 수 있어요." okLabel="답 보내기" cancelLabel="돌아가기" skin="office" busy={busy} focusRef={firstRef}
      onOk={submit} onCancel={() => onClose(null)}>
      <div className="mt-4 border-y border-gray-200 py-3 text-[15px] leading-6">
        <p className="text-[14px] font-semibold text-gray-600">{sanction.userName}님의 이의 제기</p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-gray-900">{sanction.appealText}</p>
      </div>
      <div className={`mt-4 space-y-4 ${INVALID_PLACEHOLDER}`}>
        <RadioList skin="office" legend="결정" required options={DECISIONS} value={decision} firstRef={firstRef} disabled={busy}
          error={touched ? decisionError : ''} onChange={(v) => { setDecision(v); setServerError('') }} />
        <div>
          <Field skin="office" label="답글 (당사자에게 보여요)" required error={touched || trimmed.length > REPLY_MAX ? replyError : ''}>
            <Textarea ref={replyRef} value={reply} readOnly={busy} aria-describedby={countId} onChange={(e) => { setReply(e.target.value); setServerError('') }} />
          </Field>
          <p id={countId} className={`mt-1 text-right text-[14px] tabular-nums ${trimmed.length > REPLY_MAX ? 'font-semibold text-red-700' : 'text-gray-600'}`}>{trimmed.length} / {REPLY_MAX}자</p>
        </div>
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
