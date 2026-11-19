import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Textarea } from '../common/ui'
import { errorMessage } from '../../api/axios'
import { replyAppeal } from '../../api/reportApi'
import RadioList from './RadioList'

/*
 * 이의 제기에 답하는 판 (관리자 제재 목록에서): 유지 / 취소 + 당사자에게 보일 답글
 * POST /api/admin/sanctions/{id}/appeal-reply. 답은 한 번뿐이라 보내기 전에 한 번 더 말해 줌. 성공하면 갱신된 제재 1건으로 닫힘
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
    <DialogFrame title="이의 제기에 답하기" desc="답은 한 번만 할 수 있어요." okLabel="답 보내기" cancelLabel="돌아가기" busy={busy} focusRef={firstRef}
      onOk={submit} onCancel={() => onClose(null)}>
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-800">
        <span className="block text-[13px] font-semibold text-slate-600">{sanction.userName}님의 이의 제기</span>
        <span className="whitespace-pre-wrap break-words">{sanction.appealText}</span>
      </p>
      <div className="mt-4 space-y-4">
        <RadioList legend="결정" required options={DECISIONS} value={decision} firstRef={firstRef} disabled={busy}
          error={touched ? decisionError : ''} onChange={(v) => { setDecision(v); setServerError('') }} />
        <div>
          <Field label="답글 (당사자에게 보여요)" required error={touched || trimmed.length > REPLY_MAX ? replyError : ''}>
            <Textarea ref={replyRef} value={reply} readOnly={busy} aria-describedby={countId} onChange={(e) => { setReply(e.target.value); setServerError('') }} />
          </Field>
          <p id={countId} className={`mt-1 text-right text-xs tabular-nums ${trimmed.length > REPLY_MAX ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>{trimmed.length} / {REPLY_MAX}자</p>
        </div>
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
