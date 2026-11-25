import { useId, useRef, useState } from 'react'
import { DialogFrame } from './ConfirmDialog'
import { Alert, FOCUS, Field, Input, Textarea } from './ui'
import { Icon } from './consoleIcons'
import { errorMessage } from '../../api/axios'

const REASON_MAX = 500 // 서버 RejectRequest 와 같은 한도

/*
 * 사유 입력 판 본체 — 직접 쓰지 말고 useReason() 으로 (useReason.jsx 설명 참고)
 * 확인 판(ConfirmDialog)과 같은 틀(DialogFrame) + 사유 칸(필수 · 500자 · 글자 수) + 서버 오류 한 줄
 * onSubmit(reason) 을 판 안에서 부름 → 실패하면 서버 문구를 판 안에 보이고 판은 그대로, 성공하면 onClose(결과)
 * 글자 수는 앞뒤 공백을 뺀 길이 (서버와 같은 기준)
 * numeric: 사유 대신 숫자 한 줄을 받는 판 (기본 모양 · skin="office" — 관리자 정산 운임 고치기). 숫자 자판 · 한 줄 · 글자 수 표시 없음, 값 검사는 onSubmit 이 함
 * skin="office"(화주 요청 상세 · 관리자 화면): 판 움직임 co-dialog-in + 사무용 칸 (이름표 15px · 오류 · 글자 수 14px). 연결 방식은 기본과 같음. 없으면 기본 그대로
 */
export default function ReasonModal({ title, desc, label = '사유', placeholder, okLabel = '보내기', cancelLabel, danger = false, tone, skin, numeric = false, onSubmit, onClose }) {
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false) // 한 번 보내 본 뒤부터 칸 아래 오류를 보임
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const inputRef = useRef(null)
  const countId = useId()
  const fieldId = useId() // console 칸 id (기본은 Field 가 만듦)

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

  if (tone === 'console') {
    // 기사 화면 (규칙 8 · 11 · 15): 이름표 17px 800 · 칸 2px 검정 · 모서리 0 · 18px · 오류 줄(경고 그림 + red-700 16px 800) · 글자 수 15px
    // 칸 연결은 Field 와 같음: label htmlFor · aria-describedby = 오류 줄 → 글자 수 · aria-invalid
    const errId = `${fieldId}-note`
    const change = (e) => { setText(e.target.value); setServerError('') }
    return (
      <DialogFrame tone="console" title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel ?? '돌아가기'} danger={danger} busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)}>
        <div className="mt-4">
          <label htmlFor={fieldId} className={`mb-1.5 block text-[17px] font-extrabold leading-6 ${fieldError ? 'text-red-700' : 'text-neutral-900'}`}>
            {label} <span className="text-red-700" aria-hidden="true">*</span>
          </label>
          <textarea
            id={fieldId}
            ref={inputRef}
            value={text}
            onChange={change}
            readOnly={busy}
            placeholder={placeholder}
            aria-required="true"
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? `${errId} ${countId}` : countId}
            className={`block min-h-28 w-full rounded-none border-2 bg-white px-3 py-2.5 text-[18px] font-bold leading-7 text-neutral-900 placeholder:font-semibold placeholder:text-neutral-500 ${fieldError ? 'border-red-700' : 'border-neutral-900'} ${FOCUS}`}
          />
          {fieldError && (
            <p id={errId} className="mt-2 flex items-start gap-2 text-[16px] font-extrabold leading-6 text-red-700">
              <Icon name="warn" className="mt-0.5" />
              <span className="min-w-0">{fieldError}</span>
            </p>
          )}
          <p id={countId} className={`mt-1 text-right text-[15px] font-bold tabular-nums ${over ? 'text-red-700' : 'text-neutral-600'}`}>
            {reason.length} / {REASON_MAX}자
          </p>
        </div>
        <Alert live tone="console" className="mt-3">{serverError}</Alert>
      </DialogFrame>
    )
  }

  if (skin === 'office') {
    // 화주 요청 상세: 칸 연결은 Field 와 같음 (label htmlFor · aria-describedby = 오류 줄 → 글자 수 · aria-invalid). 가장 작은 글자 14px
    const errId = `${fieldId}-note`
    return (
      <DialogFrame skin="office" title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel} danger={danger} busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)}>
        <div className="mt-4">
          <label htmlFor={fieldId} className={`mb-1.5 block text-[15px] font-semibold ${fieldError ? 'text-red-700' : 'text-gray-800'}`}>
            {label} <span className="text-red-700" aria-hidden="true">*</span>
          </label>
          {numeric ? (
            // 관리자 정산 운임 고치기만: 숫자 한 줄 (44px · 숫자 자판 · 글자 수 없음, 값 검사는 onSubmit). 오류는 서버 오류 줄과 같은 자리
            <input
              id={fieldId}
              ref={inputRef}
              inputMode="numeric"
              autoComplete="off"
              maxLength={14}
              value={text}
              onChange={(e) => { setText(e.target.value); setServerError('') }}
              readOnly={busy}
              placeholder={placeholder}
              aria-required="true"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? errId : undefined}
              className="block h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 text-[15px] tabular-nums text-gray-900 outline-none placeholder:text-gray-600 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 aria-invalid:bg-red-50"
            />
          ) : (
            <textarea
              id={fieldId}
              ref={inputRef}
              value={text}
              onChange={(e) => { setText(e.target.value); setServerError('') }}
              readOnly={busy}
              placeholder={placeholder}
              aria-required="true"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${errId} ${countId}` : countId}
              className="block min-h-24 w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-[15px] text-gray-900 outline-none placeholder:text-gray-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 aria-invalid:bg-red-50"
            />
          )}
          {fieldError && <p id={errId} className="mt-1.5 text-[14px] font-semibold text-red-700">{fieldError}</p>}
          {!numeric && (
            <p id={countId} className={`mt-1 text-right text-[14px] tabular-nums ${over ? 'font-semibold text-red-700' : 'text-gray-600'}`}>
              {reason.length} / {REASON_MAX}자
            </p>
          )}
        </div>
        <Alert live className="mt-3">{serverError}</Alert>
      </DialogFrame>
    )
  }

  return (
    <DialogFrame title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel} danger={danger} busy={busy} focusRef={inputRef} onOk={submit} onCancel={() => onClose(null)}>
      <div className="mt-4">
        <Field label={label} required error={fieldError}>
          {numeric ? (
            <Input
              ref={inputRef}
              inputMode="numeric"
              autoComplete="off"
              maxLength={14}
              value={text}
              onChange={(e) => { setText(e.target.value); setServerError('') }}
              readOnly={busy}
              placeholder={placeholder}
              aria-required="true"
              className="tabular-nums"
            />
          ) : (
            <Textarea
              ref={inputRef}
              value={text}
              onChange={(e) => { setText(e.target.value); setServerError('') }}
              readOnly={busy}
              placeholder={placeholder}
              aria-required="true"
              aria-describedby={countId}
            />
          )}
        </Field>
        {!numeric && <p id={countId} className={`mt-1 text-right text-[14px] tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
          {reason.length} / {REASON_MAX}자
        </p>}
      </div>
      <Alert live className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
