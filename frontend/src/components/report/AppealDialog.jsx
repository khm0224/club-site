import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Textarea } from '../common/ui'
import { errorMessage } from '../../api/axios'
import { appealSanction } from '../../api/reportApi'
import { DESC_MAX, DESC_MIN } from './reportReasons'

/*
 * 이의 제기 양식 (받은 제재 1건에 한 번): 내용 10~1000자 → POST /api/sanctions/{id}/appeal
 * 한 번뿐이라 보내기 전에 말해 줌. 성공하면 갱신된 제재 1건으로 닫힘, 실패는 판 안에 서버 문구
 */
export default function AppealDialog({ sanction, onClose }) {
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const inputRef = useRef(null)
  const countId = useId()

  const trimmed = text.trim()
  const over = trimmed.length > DESC_MAX
  const err = !trimmed ? '이의 제기 내용을 적어 주세요.' : trimmed.length < DESC_MIN ? `${DESC_MIN}자 이상 적어 주세요.` : over ? `${DESC_MAX}자까지 쓸 수 있어요.` : ''

  const submit = async () => {
    setTouched(true)
    if (err) { inputRef.current?.focus(); return }
    setServerError('')
    setBusy(true)
    try {
      const res = await appealSanction(sanction.sanctionId, trimmed)
      onClose(res.data ?? true)
    } catch (e) {
      setServerError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <DialogFrame title="이의 제기하기" desc={`「${sanction.typeLabel}」 제재가 억울하거나 사실과 다르다면 알려 주세요. 관리자가 다시 확인해요. 제재 1건에 한 번만 낼 수 있어요.`}
      okLabel="이의 제기" cancelLabel="돌아가기" busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)}>
      <div className="mt-4">
        <Field label="이의 제기 내용" required error={touched || over ? err : ''}>
          <Textarea ref={inputRef} value={text} readOnly={busy} aria-required="true" aria-describedby={countId}
            placeholder="어떤 점이 사실과 다른지 적어 주세요" onChange={(e) => { setText(e.target.value); setServerError('') }} />
        </Field>
        <p id={countId} className={`mt-1 text-right text-xs tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>{trimmed.length} / {DESC_MAX}자 (최소 {DESC_MIN}자)</p>
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
