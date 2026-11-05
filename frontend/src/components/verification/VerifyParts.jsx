import { useState } from 'react'
import { Link } from 'react-router-dom'
import { confirmPhoneCode, requestPhoneCode } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Input } from '../common/ui'
import { phoneFormat } from '../../utils/format'

// 인증 화면 공통 조각 (VERIFICATION_ROADMAP.md 7장)
// 모양은 다른 업무 화면과 같게: 흰 판(rounded-lg + 테두리) · 판 머리(제목 · 설명) · 라벨 고정 폭 줄

/** 인증 화면 머리 타일 아이콘 (방패 + 체크) */
export const VERIFY_ICON = 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6zM9 12l2 2 4-4'

/**
 * 인증 안 된 계정에 레이아웃 상단에 보여주는 안내 띠 — 화면에서 가장 먼저 눈에 들어오게
 * 왼쪽 굵은 색 막대 + 아이콘 타일(처음 한 번 퍼지는 고리) + 두 줄 글 + 큰 버튼
 * 인증 전 = 주황, 거절 = 빨강
 */
export function VerifyBanner({ status, to, what }) {
  const rejected = status === 'REJECTED'
  const c = rejected
    ? { box: 'border-rose-300 bg-rose-50 before:bg-rose-500', tile: 'bg-rose-500 text-white', ring: 'bg-rose-400', title: 'text-rose-900', desc: 'text-rose-800' }
    : { box: 'border-amber-300 bg-amber-50 before:bg-amber-500', tile: 'bg-amber-500 text-white', ring: 'bg-amber-400', title: 'text-amber-950', desc: 'text-amber-900' }
  return (
    <div
      role="status"
      className={`relative mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-lg border py-4 pl-6 pr-4 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1.5 sm:pr-5 ${c.box}`}
    >
      <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-lg ${c.tile}`} aria-hidden="true">
        <span className={`absolute inset-0 rounded-lg opacity-60 motion-safe:animate-[ping_1.2s_ease-out_2_forwards] motion-reduce:hidden ${c.ring}`} />
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="relative"><path d={VERIFY_ICON} /></svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[17px] font-bold ${c.title}`}>{rejected ? '인증이 거절됐어요' : '아직 인증 전이에요'}</p>
        <p className={`mt-0.5 text-[15px] ${c.desc}`}>
          {rejected ? `사유를 확인하고 고쳐서 다시 신청하면 ${what}할 수 있어요.` : `인증을 마쳐야 ${what}할 수 있어요. 몇 분이면 끝나요.`}
        </p>
      </div>
      <Link
        to={to}
        className={`inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-5 text-[15px] font-bold text-white shadow-sm hover:bg-indigo-800 sm:w-auto ${FOCUS}`}
      >
        {rejected ? '다시 신청하기' : '지금 인증하기'}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </Link>
    </div>
  )
}

/** 인증이 필요한 기능 자리에 폼 대신 보여주는 안내 */
export function VerifyRequired({ title, desc, to }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-slate-100 text-slate-500" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
      </span>
      <p className="mt-4 text-[17px] font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-[15px] text-slate-600">{desc}</p>
      <Link to={to} className={`mt-5 inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>인증하러 가기</Link>
    </div>
  )
}

/** 단계 판: 머리(번호 타일 · 제목 · 완료 · 설명) + 내용 */
export function StepCard({ n, title, done, desc, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md text-[14px] font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'}`} aria-hidden="true">
          {done ? <CheckIcon /> : n}
        </span>
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-[17px] font-bold leading-7 text-slate-900">
            {title}
            {done && <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[13px] font-semibold text-emerald-700">완료</span>}
          </h2>
          {desc && <p className="mt-0.5 text-[14px] text-slate-500">{desc}</p>}
        </div>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  )
}

/** 판 안 항목 한 줄: 라벨 고정 폭 + 값 왼쪽 정렬 */
export function Row({ label, children }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 px-5 py-3.5 last:border-b-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-6">
      <dt className="text-[15px] text-slate-500">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children ?? '-'}</dd>
    </div>
  )
}

/**
 * 가상 휴대폰 본인인증: 번호 입력 → 인증번호 받기(시연용으로 화면에 표시) → 확인
 * phone 은 부모가 들고 있음 (시연용 예시 채우기 버튼이 번호도 바꾸기 때문)
 * 기사는 휴대폰에서 하므로 입력칸 · 버튼 높이 48px
 */
export function PhoneVerify({ verified, phone, onPhoneChange, onVerified }) {
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(null) // { demoCode, expiresInSeconds }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (verified) {
    return (
      <p className="flex items-center gap-2 text-[15px] text-slate-700">
        <span className="grid h-5 w-5 place-items-center rounded bg-emerald-600 text-white" aria-hidden="true"><CheckIcon size={12} /></span>
        본인인증을 마쳤어요{phone ? <span className="tabular-nums text-slate-500">· {phone}</span> : ''}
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
          <Input id="verify-phone" big className="tabular-nums" value={phone} onChange={(e) => { onPhoneChange(phoneFormat(e.target.value)); setSent(null) }}
            placeholder="010-1234-5678" inputMode="numeric" autoComplete="tel" />
          <Button type="button" variant="outline" className="h-12 shrink-0 px-4 text-[15px]" onClick={onRequest} disabled={busy || phone.replace(/\D/g, '').length < 10}>
            {sent ? '다시 받기' : '인증번호 받기'}
          </Button>
        </div>
        <p className="mt-1.5 text-[13px] text-slate-500">휴대폰 명의자 이름이 가입한 이름과 같아야 해요.</p>
      </div>

      {sent && (
        <form onSubmit={onConfirm} className="space-y-3 border-t border-slate-100 pt-4">
          <p className="text-[14px] text-slate-600">
            시연용 인증번호 <b className="rounded-md bg-slate-100 px-2 py-0.5 font-bold tabular-nums tracking-widest text-slate-900">{sent.demoCode}</b>
            <span className="ml-2 text-slate-500">{Math.round(sent.expiresInSeconds / 60)}분 안에 입력해 주세요</span>
          </p>
          <div className="flex gap-2">
            <Input aria-label="인증번호 6자리" big className="tabular-nums tracking-widest" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="인증번호 6자리" inputMode="numeric" autoComplete="one-time-code" />
            <Button type="submit" className="h-12 shrink-0 px-6 text-[15px]" disabled={busy || code.length !== 6}>확인</Button>
          </div>
        </form>
      )}
      <Alert>{error}</Alert>
    </div>
  )
}

/** 인증 신청 결과: 항목별 통과 · 실패 + 사유 (checks: [{ item, label, passed, message }]) */
export function CheckResults({ result }) {
  if (!result) return null
  const ok = result.status === 'APPROVED'
  return (
    <section aria-live="polite" className={`overflow-hidden rounded-lg border bg-white ${ok ? 'border-emerald-300' : 'border-rose-300'}`}>
      <div className={`border-b px-5 py-4 sm:px-6 ${ok ? 'border-emerald-100 bg-emerald-50' : 'border-rose-100 bg-rose-50'}`}>
        <h2 className={`text-[17px] font-bold ${ok ? 'text-emerald-800' : 'text-rose-800'}`}>{ok ? '인증이 승인됐어요' : '인증이 거절됐어요'}</h2>
        {!ok && <p className="mt-0.5 text-[14px] text-rose-800">빨간 항목을 고치거나 일하는 방식을 바꿔 다시 신청할 수 있어요.</p>}
      </div>
      <ul className="divide-y divide-slate-100">
        {result.checks.map((c) => (
          <li key={c.item} className="flex items-start gap-3 px-5 py-3 text-[15px] sm:px-6">
            <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded text-white ${c.passed ? 'bg-emerald-600' : 'bg-rose-600'}`} aria-hidden="true">
              {c.passed ? <CheckIcon size={12} /> : <XIcon />}
            </span>
            <span className="min-w-0">
              <span className="sr-only">{c.passed ? '통과: ' : '실패: '}</span>
              <b className="font-semibold text-slate-900">{c.label}</b>
              <span className={`block text-[14px] ${c.passed ? 'text-slate-500' : 'font-semibold text-rose-700'}`}>{c.message}</span>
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
    <details className="group overflow-hidden rounded-lg border border-slate-200 bg-white">
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 sm:px-6 ${FOCUS}`}>
        시연용 예시 채우기
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <div className="border-t border-slate-100 px-5 py-4 sm:px-6">
        <p className="text-[13px] text-slate-500">가상 기관 데이터의 번호를 채워요. 가입한 이름이 예시 이름과 같아야 통과해요.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {examples.map((ex) => (
            <button key={ex.key} type="button" onClick={() => onFill(ex)}
              className={`rounded-md border px-3 py-2 text-[13px] font-semibold ${ex.fail ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-slate-300 text-slate-800 hover:bg-slate-50'} ${FOCUS}`}>
              {ex.title}
            </button>
          ))}
        </div>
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
