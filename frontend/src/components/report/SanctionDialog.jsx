import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Input, Textarea } from '../common/ui'
import { errorMessage } from '../../api/axios'
import { sanctionReport, sanctionUser } from '../../api/reportApi'
import { INVALID_PLACEHOLDER } from '../company/office'
import RadioList from './RadioList'

/*
 * 관리자 제재 판 (신고 상세에서): 종류 → (일시 정지면 일수) → 당사자에게 보일 사유 → 관리자 메모(선택)
 * POST /api/admin/reports/{id}/sanction. 성공하면 갱신된 신고 상세로 닫힘, 실패(영구 정지인데 진행 중 운송 등)는 판 안에 문구
 * direct: 신고 없이 회원에게 바로 제재 (제재 목록에서). 이메일 칸이 생기고 관리자 메모는 없음 → POST /api/admin/sanctions, 성공하면 제재 1건
 * 숫자는 제안값 (일시 정지 1~90일, 사유 500자, 메모 1000자) — 서버가 최종 검사
 * 겉모양: 사무용 (판 skin="office" · 칸 skin="office" · 글자 수 14px). 관리자 화면에서만 씀
 */
const COUNT = 'mt-1 text-right text-[14px] tabular-nums'
const TYPES = [
  { value: 'WARNING', label: '경고', desc: '기록과 알림만 남아요. 이용에는 영향이 없어요.' },
  { value: 'SUSPENSION', label: '일시 정지', desc: '기간 동안 새 일(요청 등록 · 지원 · 수락 등)만 막아요. 하던 운송은 그대로예요.' },
  { value: 'BAN', label: '영구 정지', desc: '로그인이 막혀요. 진행 중인 운송이 없을 때만 할 수 있어요.' },
]
const DAYS_MIN = 1
const DAYS_MAX = 90
const REASON_MAX = 500
const MEMO_MAX = 1000

export default function SanctionDialog({ reportId, targetName, direct = false, onClose }) {
  const [email, setEmail] = useState('')
  const [type, setType] = useState('')
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const [memo, setMemo] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const emailRef = useRef(null)
  const firstRef = useRef(null)
  const daysRef = useRef(null)
  const reasonRef = useRef(null)
  const countId = useId()

  const trimmed = reason.trim()
  const daysNum = Number(days)
  const emailError = !direct ? '' : !email.trim() ? '제재할 회원의 이메일을 적어 주세요.' : !email.includes('@') ? '이메일 모양으로 적어 주세요.' : ''
  const typeError = type ? '' : '제재 종류를 골라 주세요.'
  const daysError = type !== 'SUSPENSION' ? '' : !Number.isInteger(daysNum) || daysNum < DAYS_MIN || daysNum > DAYS_MAX ? `${DAYS_MIN}~${DAYS_MAX}일 사이로 적어 주세요.` : ''
  const reasonError = !trimmed ? '당사자에게 보여 줄 사유를 적어 주세요.' : trimmed.length > REASON_MAX ? `${REASON_MAX}자까지 쓸 수 있어요.` : ''
  const memoError = memo.trim().length > MEMO_MAX ? `${MEMO_MAX}자까지 쓸 수 있어요.` : ''

  const submit = async () => {
    setTouched(true)
    if (emailError) { emailRef.current?.focus(); return }
    if (typeError) { firstRef.current?.focus(); return }
    if (daysError) { daysRef.current?.focus(); return }
    if (reasonError) { reasonRef.current?.focus(); return }
    if (memoError) return
    setServerError('')
    setBusy(true)
    try {
      const body = { sanctionType: type, reason: trimmed }
      if (!direct) body.memo = memo.trim() || undefined
      if (type === 'SUSPENSION') body.days = daysNum
      const res = direct ? await sanctionUser({ ...body, email: email.trim() }) : await sanctionReport(reportId, body)
      onClose(res.data)
    } catch (err) {
      setServerError(errorMessage(err))
      setBusy(false)
    }
  }

  const okLabel = type === 'BAN' ? '영구 정지하기' : type === 'SUSPENSION' ? '일시 정지하기' : type === 'WARNING' ? '경고하기' : '제재하기'
  return (
    <DialogFrame title={direct ? '회원에게 바로 제재하기' : `${targetName}님을 제재할까요?`} desc={direct ? '신고 없이 주는 제재예요. 받은 사람에게 알림이 바로 가요. 되돌리려면 제재 목록에서 취소해요.' : '제재는 되돌릴 수는 있지만(취소), 받은 사람에게 알림이 바로 가요.'} okLabel={okLabel} cancelLabel="돌아가기" danger
      skin="office" busy={busy} focusRef={direct ? emailRef : firstRef} onOk={submit} onCancel={() => onClose(null)}>
      <div className={`mt-4 space-y-4 ${INVALID_PLACEHOLDER}`}>
        {direct && (
          <Field skin="office" label="회원 이메일" required error={touched ? emailError : ''}>
            <Input ref={emailRef} type="email" autoComplete="off" value={email} readOnly={busy} placeholder="예: driver@example.com"
              onChange={(e) => { setEmail(e.target.value); setServerError('') }} />
          </Field>
        )}
        <RadioList skin="office" legend="제재 종류" required options={TYPES} value={type} firstRef={firstRef} disabled={busy}
          error={touched ? typeError : ''} onChange={(v) => { setType(v); setServerError('') }} />
        {type === 'SUSPENSION' && (
          <Field skin="office" label="정지 기간 (일)" required error={touched ? daysError : ''} hint={`${DAYS_MIN}~${DAYS_MAX}일`}>
            <Input ref={daysRef} type="number" inputMode="numeric" min={DAYS_MIN} max={DAYS_MAX} value={days} readOnly={busy}
              onChange={(e) => { setDays(e.target.value); setServerError('') }} />
          </Field>
        )}
        <div>
          <Field skin="office" label="사유 (당사자에게 보여요)" required error={touched || trimmed.length > REASON_MAX ? reasonError : ''}>
            <Textarea ref={reasonRef} value={reason} readOnly={busy} aria-describedby={countId}
              placeholder="예: 약속한 시간에 오지 않고 연락이 되지 않았어요" onChange={(e) => { setReason(e.target.value); setServerError('') }} />
          </Field>
          <p id={countId} className={`${COUNT} ${trimmed.length > REASON_MAX ? 'font-semibold text-red-700' : 'text-gray-600'}`}>{trimmed.length} / {REASON_MAX}자</p>
        </div>
        {!direct && (
          <Field skin="office" label="관리자 메모 (선택, 관리자만 봐요)" error={memoError}>
            <Textarea value={memo} readOnly={busy} onChange={(e) => { setMemo(e.target.value); setServerError('') }} />
          </Field>
        )}
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
