import { useId, useRef, useState } from 'react'
import { DialogFrame } from '../common/ConfirmDialog'
import { Alert, Field, Textarea } from '../common/ui'
import RadioList from './RadioList'
import { errorMessage } from '../../api/axios'
import { createReport } from '../../api/reportApi'
import { DESC_MAX, DESC_MIN, reasonOptions } from './reportReasons'
import DemoFillButton from '../../demo/DemoFillButton'
import { demoReport } from '../../demo/demoFill'

/*
 * 신고 양식 판 본체 — 직접 쓰지 말고 useReport() 로 (useReport.jsx 설명 참고)
 * 사유(하나 고르기) + 내용(10~1000자) → POST /api/reports. 신고당할 사람은 서버가 정함 (화면은 이름만 보여 줌)
 * 실패하면 서버 문구(이미 신고함 · 기간 지남 · 하루 한도 등)를 판 안에 보이고 판은 그대로, 성공하면 신고 1건으로 닫힘
 * 사유는 눈에 다 보이는 라디오 (60대 · 휴대폰에서 숨은 목록을 열지 않아도 되게). 방향키는 브라우저 기본 라디오 동작
 * tone="console"(기사 운송 내역, 작은모양_통일 규칙 8 · 9 · 11): 판 · 라디오 · 칸 · 글자 수 · 오류 줄만 기사 모양. 동작 · 문구 같음, 없으면 기본 그대로
 */
export default function ReportDialog({ assignmentId, targetName, role, tone, onClose }) {
  const con = tone === 'console'
  const options = reasonOptions(role)
  const [reason, setReason] = useState('')
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false) // 한 번 보내 본 뒤부터 칸 아래 오류를 보임
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const textRef = useRef(null)
  const firstRef = useRef(null)
  const countId = useId()

  const description = text.trim()
  const reasonError = reason ? '' : '신고 사유를 골라 주세요.'
  const over = description.length > DESC_MAX
  const textError = !description ? '신고 내용을 적어 주세요.' : description.length < DESC_MIN ? `${DESC_MIN}자 이상 적어 주세요.` : over ? `${DESC_MAX}자까지 쓸 수 있어요.` : ''
  const textShown = touched ? textError : over ? textError : '' // 1000자 넘으면 바로, 나머지는 보내 볼 때

  const submit = async () => {
    setTouched(true)
    if (reasonError) { firstRef.current?.focus(); return }
    if (textError) { textRef.current?.focus(); return }
    setServerError('')
    setBusy(true)
    try {
      const res = await createReport({ shipmentAssignmentId: assignmentId, reasonCode: reason, description })
      onClose(res.data)
    } catch (err) {
      setServerError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <DialogFrame
      title={targetName ? `${targetName}님을 신고할까요?` : '신고하기'}
      desc="관리자가 확인한 뒤 처리해요. 처리되기 전에는 상대방에게 알려지지 않아요."
      okLabel="신고하기"
      cancelLabel="취소"
      danger
      busy={busy}
      focusRef={firstRef}
      onOk={submit}
      onCancel={() => onClose(null)}
      tone={tone}
    >
      {/* 발표용: 사유 · 내용을 한 번에 채움 (신고는 발표자가) */}
      <DemoFillButton className="mt-4" onClick={() => { const d = demoReport(options); setReason(d.reason); setText(d.text); setServerError('') }} />
      <div className="mt-4">
        <RadioList tone={tone} legend="신고 사유" required options={options} value={reason} firstRef={firstRef} disabled={busy}
          error={touched ? reasonError : ''} onChange={(v) => { setReason(v); setServerError('') }} />
      </div>

      <div className="mt-4">
        <Field tone={tone} label="신고 내용" required error={textShown}>
          <Textarea
            tone={tone}
            ref={textRef}
            value={text}
            onChange={(e) => { setText(e.target.value); setServerError('') }}
            readOnly={busy}
            placeholder="언제, 어떤 일이 있었는지 적어 주세요"
            aria-required="true"
            aria-describedby={countId}
          />
        </Field>
        <p id={countId} className={con ? `mt-1 text-right text-[15px] font-bold tabular-nums ${over ? 'text-red-700' : 'text-neutral-600'}` : `mt-1 text-right text-[14px] tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
          {description.length} / {DESC_MAX}자 (최소 {DESC_MIN}자)
        </p>
      </div>
      <Alert live tone={tone} className="mt-3">{serverError}</Alert>
    </DialogFrame>
  )
}
