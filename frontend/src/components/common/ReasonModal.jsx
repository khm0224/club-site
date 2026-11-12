import { useId, useRef, useState } from 'react'
import { DialogFrame } from './ConfirmDialog'
import { Alert, Field, Textarea } from './ui'
import { errorMessage } from '../../api/axios'

const REASON_MAX = 500 // 서버 RejectRequest 와 같은 한도

/*
 * 사유 입력 판 본체 — 직접 쓰지 말고 useReason() 으로 (useReason.jsx 설명 참고)
 * 확인 판(ConfirmDialog)과 같은 틀(DialogFrame) + 사유 칸(필수 · 500자 · 글자 수) + 서버 오류 한 줄
 * onSubmit(reason) 을 판 안에서 부름 → 실패하면 서버 문구를 판 안에 보이고 판은 그대로, 성공하면 onClose(결과)
 * 글자 수는 앞뒤 공백을 뺀 길이 (서버와 같은 기준)
 */
export default function ReasonModal({ title, desc, label = '사유', placeholder, okLabel = '보내기', cancelLabel = '취소', danger = false, onSubmit, onClose }) {
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false) // 한 번 보내 본 뒤부터 칸 아래 오류를 보임
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const inputRef = useRef(null)
  const countId = useId()

  const reason = text.trim()
  const over = reason.length > REASON_MAX
  const invalid = !reason ? '사유를 입력해 주세요.' : over ? `${REASON_MAX}자까지 쓸 수 있어요.` : ''
  const fieldError = touched ? invalid : over ? invalid : '' // 500자 넘으면 바로, 비어 있음은 보내 볼 때

  const submit = async () => {
    setTouched(true)
    if (invalid) { inputRef.current?.focus(); return }
    setServerError('')
    setBusy(true)
    try {
      const res = await onSubmit(reason)
      onClose(res ?? true)
    } catch (err) {
      setServerError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <DialogFrame title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel} danger={danger} busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)}>
      <div className="mt-4">
        <Field label={label} required error={fieldError}>
          <Textarea
            ref={inputRef}
            value={text}
            onChange={(e) => { setText(e.target.value); setServerError('') }}
            readOnly={busy}
            placeholder={placeholder}
            aria-required="true"
            aria-describedby={countId}
          />
        </Field>
        <p id={countId} className={`mt-1 text-right text-xs tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
          {reason.length} / {REASON_MAX}자
        </p>
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
