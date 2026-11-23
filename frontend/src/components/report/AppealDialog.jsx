import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Textarea } from '../common/ui'
import { errorMessage } from '../../api/axios'
import { appealSanction } from '../../api/reportApi'
import { DESC_MAX, DESC_MIN } from './reportReasons'
import { Notice } from '../company/OfficeParts'
import { INVALID_PLACEHOLDER } from '../company/office'

/*
 * 이의 제기 양식 (받은 제재 1건에 한 번): 내용 10~1000자 → POST /api/sanctions/{id}/appeal
 * 한 번뿐이라 보내기 전에 말해 줌. 성공하면 갱신된 제재 1건으로 닫힘, 실패는 판 안에 서버 문구
 * skin="office": 화주 신고 · 제재 화면 — 판이 나타나는 움직임(DialogFrame skin) · 칸(Field skin) · 글자 수 14px gray-600 · 서버 문구는 오류 안내 그대로
 * 기본(기사 화면): 배차 콘솔 모양 (DialogFrame · Field · Textarea · Alert tone="console", 글자 수 15px)
 */
export default function AppealDialog({ sanction, onClose, skin }) {
  const office = skin === 'office'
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
      okLabel="이의 제기" cancelLabel="돌아가기" busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)} skin={office ? 'office' : undefined} tone={office ? undefined : 'console'}>
      <div className={office ? `mt-4 ${INVALID_PLACEHOLDER}` : 'mt-4'}>
        <Field label="이의 제기 내용" required error={touched || over ? err : ''} skin={office ? 'office' : undefined} tone={office ? undefined : 'console'}>
          <Textarea tone={office ? undefined : 'console'} ref={inputRef} value={text} readOnly={busy} aria-required="true" aria-describedby={countId}
            placeholder="어떤 점이 사실과 다른지 적어 주세요" onChange={(e) => { setText(e.target.value); setServerError('') }} />
        </Field>
        <p id={countId} className={office ? `mt-1 text-right tabular-nums text-[14px] leading-5 ${over ? 'font-semibold text-rose-700' : 'text-gray-600'}` : `mt-1 text-right text-[15px] font-bold tabular-nums ${over ? 'text-red-700' : 'text-neutral-600'}`}>{trimmed.length} / {DESC_MAX}자 (최소 {DESC_MIN}자)</p>
      </div>
      {office
        ? <div aria-live="polite">{serverError && <Notice tone="error" className="mt-3">{serverError}</Notice>}</div>
        : <Alert live tone="console" className="mt-3">{serverError}</Alert>}
    </DialogFrame>
  )
}
