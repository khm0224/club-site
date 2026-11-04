import { useState } from 'react'
import { Link } from 'react-router-dom'
import { confirmPhoneCode, requestPhoneCode } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Input } from '../common/ui'
import { phoneFormat } from '../../utils/format'

// 인증 화면 공통 조각 (VERIFICATION_ROADMAP.md 7장)

/** 인증 안 된 계정에 레이아웃 상단에 보여주는 안내 */
export function VerifyBanner({ status, to, what }) {
  const rejected = status === 'REJECTED'
  return (
    <div role="status" className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-[14px] ring-1 ${rejected ? 'bg-rose-50 text-rose-800 ring-rose-200' : 'bg-amber-50 text-amber-900 ring-amber-200'}`}>
      <p>
        <b className="font-semibold">{rejected ? '인증이 거절됐어요.' : '인증이 필요해요.'}</b>{' '}
        {rejected ? '사유를 확인하고 다시 신청해 주세요.' : `인증을 완료해야 ${what}할 수 있어요.`}
      </p>
      <Link to={to} className={`inline-flex h-9 shrink-0 items-center rounded-lg bg-slate-900 px-3.5 text-[13px] font-semibold text-white hover:bg-slate-700 ${FOCUS}`}>
        {rejected ? '다시 신청하기' : '인증하기'}
      </Link>
    </div>
  )
}

/** 인증이 필요한 기능 자리에 폼 대신 보여주는 안내 */
export function VerifyRequired({ title, desc, to }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p className="text-[17px] font-bold text-slate-900">{title}</p>
      <p className="mt-1.5 text-[15px] text-slate-600">{desc}</p>
      <Link to={to} className={`mt-5 inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>인증하러 가기</Link>
    </div>
  )
}

/** 섹션 머리: 번호 + 제목 + 완료 표시 */
export function StepHead({ n, title, done, desc }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2.5 text-[17px] font-bold text-slate-900">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] ${done ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'}`} aria-hidden="true">
          {done ? <CheckIcon /> : n}
        </span>
        {title}
        {done && <span className="text-[13px] font-semibold text-emerald-700">완료</span>}
      </h2>
      {desc && <p className="mt-1 pl-9.5 text-[14px] text-slate-600">{desc}</p>}
    </div>
  )
}

/**
 * 가상 휴대폰 본인인증: 번호 입력 → 인증번호 받기(시연용으로 화면에 표시) → 확인
 * phone 은 부모가 들고 있음 (시연용 예시 채우기 버튼이 번호도 바꾸기 때문)
 */
export function PhoneVerify({ verified, phone, onPhoneChange, onVerified }) {
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(null) // { demoCode, expiresInSeconds }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (verified) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[15px] text-emerald-800 ring-1 ring-emerald-200">
        <CheckIcon /> 본인인증을 마쳤어요{phone ? ` · ${phone}` : ''}
      </p>
    )
  }

  const onRequest = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await requestPhoneCode(phone)
      setSent(res.data)
      setCode('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onConfirm = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await confirmPhoneCode(phone, code)
      await onVerified(res.data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="verify-phone" className="mb-1.5 block text-sm font-medium text-slate-700">휴대폰 번호</label>
        <div className="flex gap-2">
          <Input id="verify-phone" value={phone} onChange={(e) => { onPhoneChange(phoneFormat(e.target.value)); setSent(null) }}
            placeholder="010-1234-5678" inputMode="numeric" autoComplete="tel" />
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={onRequest} disabled={busy || phone.replace(/\D/g, '').length < 10}>
            {sent ? '다시 받기' : '인증번호 받기'}
          </Button>
        </div>
        <p className="mt-1 text-xs text-slate-500">휴대폰 명의자 이름이 가입한 이름과 같아야 해요.</p>
      </div>

      {sent && (
        <form onSubmit={onConfirm} className="space-y-3">
          <p className="rounded-lg bg-indigo-50 px-4 py-2.5 text-[14px] text-indigo-800 ring-1 ring-indigo-200">
            시연용 인증번호 <b className="font-bold tabular-nums tracking-widest">{sent.demoCode}</b> · {Math.round(sent.expiresInSeconds / 60)}분 안에 입력해 주세요
          </p>
          <div className="flex gap-2">
            <Input aria-label="인증번호 6자리" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="인증번호 6자리" inputMode="numeric" autoComplete="one-time-code" />
            <Button type="submit" className="h-11 shrink-0" disabled={busy || code.length !== 6}>확인</Button>
          </div>
        </form>
      )}
      <Alert>{error}</Alert>
    </div>
  )
}

/** 인증 신청 결과: 항목별 ✅/❌ + 사유 (checks: [{ item, label, passed, message }]) */
export function CheckResults({ result }) {
  if (!result) return null
  const ok = result.status === 'APPROVED'
  return (
    <section aria-live="polite" className={`rounded-2xl p-5 ring-1 sm:p-6 ${ok ? 'bg-emerald-50 ring-emerald-200' : 'bg-rose-50 ring-rose-200'}`}>
      <h2 className={`text-[17px] font-bold ${ok ? 'text-emerald-800' : 'text-rose-800'}`}>
        {ok ? '인증이 승인됐어요' : '인증이 거절됐어요'}
      </h2>
      {!ok && <p className="mt-1 text-[14px] text-rose-800">❌ 표시된 항목을 고치거나 일하는 방식을 바꿔 다시 신청할 수 있어요.</p>}
      <ul className="mt-3 space-y-2 text-[15px]">
        {result.checks.map((c) => (
          <li key={c.item} className="flex items-start gap-2.5">
            <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${c.passed ? 'bg-emerald-600' : 'bg-rose-600'}`} aria-hidden="true">
              {c.passed ? <CheckIcon size={12} /> : <XIcon />}
            </span>
            <span>
              <span className="sr-only">{c.passed ? '통과: ' : '실패: '}</span>
              <b className="font-semibold text-slate-900">{c.label}</b>
              <span className={c.passed ? 'text-slate-600' : 'font-semibold text-rose-700'}> · {c.message}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 시연용 예시 채우기 버튼 묶음 (판단은 서버가 하므로 번호를 프론트에 둬도 괜찮음 — 로드맵 7장) */
export function DemoFill({ examples, onFill }) {
  return (
    <details className="rounded-xl bg-slate-50 px-4 py-3 text-[14px] ring-1 ring-slate-200">
      <summary className={`cursor-pointer rounded font-semibold text-slate-700 ${FOCUS}`}>시연용 예시 채우기</summary>
      <p className="mt-2 text-[13px] text-slate-600">가상 기관 데이터의 번호를 채워요. 가입한 이름이 예시 이름과 같아야 통과해요.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {examples.map((ex) => (
          <button key={ex.key} type="button" onClick={() => onFill(ex)}
            className={`rounded-lg px-3 py-2 text-[13px] font-semibold ring-1 ${ex.fail ? 'bg-white text-rose-700 ring-rose-200 hover:bg-rose-50' : 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-100'} ${FOCUS}`}>
            {ex.title}
          </button>
        ))}
      </div>
    </details>
  )
}

function CheckIcon({ size = 14 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg>
}
function XIcon() {
  return <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
}
