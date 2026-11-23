import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { confirmPasswordReset, requestPasswordReset } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { phoneFormat } from '../utils/format'
import { Alert, Field, Input, FOCUS } from '../components/common/ui'
import PublicButton from '../components/auth/PublicButton'
import { AUTH_H1, AUTH_LEAD, BTN_PRIMARY, INVALID_PH, TEXT_BTN, TEXT_LINK } from '../components/auth/publicLook'
import PublicHeader from '../components/layout/PublicHeader'

const RESEND_WAIT = 60 // 서버 S2 규칙과 같음 (60초 안 재요청은 429)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^01\d-\d{3,4}-\d{4}$/

function validateInfo({ email, phone }) {
  const errs = {}
  if (!email) errs.email = '이메일을 입력해 주세요.'
  else if (!EMAIL_RE.test(email)) errs.email = '이메일 형식이 올바르지 않습니다.'
  if (!phone) errs.phone = '휴대폰 번호를 입력해 주세요.'
  else if (!PHONE_RE.test(phone)) errs.phone = '휴대폰 번호는 010-1234-5678 형식으로 입력해 주세요.'
  return errs
}

function validateReset({ code, newPassword, confirm }) {
  const errs = {}
  if (!/^\d{6}$/.test(code)) errs.code = '인증번호 6자리를 입력해 주세요.'
  if (newPassword.length < 8 || newPassword.length > 50) errs.newPassword = '비밀번호는 8~50자로 입력해 주세요.'
  if (!errs.newPassword && confirm !== newPassword) errs.confirm = '새 비밀번호가 서로 다릅니다.'
  return errs
}

/*
 * 비밀번호 찾기 (S3, 로그인 안 함)
 * ① 이메일 + 본인인증한 휴대폰 → 서버는 일치 여부와 관계없이 같은 문구 (계정이 있는지 알려주지 않음)
 * ② 문자로 받은 인증번호 + 새 비밀번호 → 성공하면 모든 기기 로그아웃, 로그인 화면으로
 * 인증번호는 응답에 없음 (본인인증의 시연용 번호 표시와 다른 점). 시연 때는 백엔드 콘솔에 찍힘
 */
export default function PasswordResetPage() {
  const [step, setStep] = useState('info') // info → reset
  const [info, setInfo] = useState({ email: '', phone: '' })
  const [form, setForm] = useState({ code: '', newPassword: '', confirm: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentAt, setSentAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const codeRef = useRef(null)
  const emailRef = useRef(null)
  const navigate = useNavigate()

  // 다시 받기 대기 초를 1초마다 갱신 (②에서만)
  useEffect(() => {
    if (step !== 'reset') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [step])
  const resendLeft = Math.max(0, RESEND_WAIT - Math.floor((now - sentAt) / 1000))

  const clearFieldError = (name) =>
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })

  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    formEl.elements.namedItem(Object.keys(errs)[0])?.focus()
  }

  const send = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await requestPasswordReset(info.email.trim(), info.phone)
      flushSync(() => {
        setNotice(res.message)
        setSentAt(Date.now())
        setNow(Date.now())
        setForm((f) => ({ ...f, code: '' }))
        setFieldErrors({})
        setStep('reset')
      })
      codeRef.current?.focus()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onRequest = (e) => {
    e.preventDefault()
    if (busy) return
    const errs = validateInfo({ email: info.email.trim(), phone: info.phone })
    if (Object.keys(errs).length) return showFieldErrors(e.currentTarget, errs)
    send()
  }

  const onReset = async (e) => {
    e.preventDefault()
    if (busy) return
    const formEl = e.currentTarget
    setError('')
    const errs = validateReset(form)
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)
    setBusy(true)
    try {
      await confirmPasswordReset({ email: info.email.trim(), phone: info.phone, code: form.code, newPassword: form.newPassword })
      navigate('/login?reset=1', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setForm((f) => ({ ...f, code: '' }))
      codeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const backToInfo = () => {
    flushSync(() => {
      setStep('info')
      setError('')
      setNotice('')
      setFieldErrors({})
    })
    emailRef.current?.focus()
  }

  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />
      {/* 공개 화면 모양 (메인과 같은 글자 · 버튼, publicLook) */}
      <main className="mx-auto w-full max-w-[26rem] px-4 pb-20 pt-12 sm:pt-16">
        <h1 className={AUTH_H1}>비밀번호 찾기</h1>
        <p className={AUTH_LEAD}>
          {step === 'info' ? '가입한 이메일과 본인인증한 휴대폰 번호를 입력해 주세요.' : '문자로 받은 인증번호와 새 비밀번호를 입력해 주세요.'}
        </p>

        <Alert live className="mt-10">{error}</Alert>

        {step === 'info' ? (
          <form onSubmit={onRequest} noValidate className={`space-y-5 ${INVALID_PH} ${error ? 'mt-4' : 'mt-10'}`}>
            <Field skin="public" label="이메일" error={fieldErrors.email}>
              <Input big ref={emailRef} name="email" type="email" autoComplete="email" placeholder="name@company.com" value={info.email}
                onChange={(e) => { setInfo({ ...info, email: e.target.value }); clearFieldError('email') }} autoFocus />
            </Field>
            <Field skin="public" label="휴대폰 번호" error={fieldErrors.phone}>
              <Input big name="phone" inputMode="numeric" autoComplete="tel" placeholder="010-0000-0000" value={info.phone}
                onChange={(e) => { setInfo({ ...info, phone: phoneFormat(e.target.value) }); clearFieldError('phone') }} />
            </Field>
            <PublicButton type="submit" className={`${BTN_PRIMARY} mt-2`} busy={busy}>{busy ? '보내는 중…' : '인증번호 받기'}</PublicButton>
          </form>
        ) : (
          <form onSubmit={onReset} noValidate className={`space-y-5 ${INVALID_PH} ${error ? 'mt-4' : 'mt-10'}`}>
            <Alert live type="info">{notice}</Alert>
            {import.meta.env.DEV && (
              // 시연: 문자 대신 백엔드 콘솔에 찍힘 (응답 · 화면에는 일부러 없음)
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-[14px] text-slate-600">
                <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[14px] font-semibold text-slate-700">시연용</span>
                인증번호는 백엔드 콘솔의 <b className="font-semibold">[문자 발송 흉내]</b> 줄에 있어요.
              </p>
            )}
            <Field skin="public" label="인증번호" hint="3분 안에 입력해 주세요." error={fieldErrors.code}>
              <Input big ref={codeRef} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6자리 숫자" value={form.code}
                onChange={(e) => { setForm({ ...form, code: e.target.value.replace(/\D/g, '') }); clearFieldError('code') }} />
            </Field>
            <Field skin="public" label="새 비밀번호" hint="8~50자" error={fieldErrors.newPassword}>
              <Input big name="newPassword" type="password" autoComplete="new-password" value={form.newPassword}
                onChange={(e) => { setForm({ ...form, newPassword: e.target.value }); clearFieldError('newPassword') }} />
            </Field>
            <Field skin="public" label="새 비밀번호 확인" error={fieldErrors.confirm}>
              <Input big name="confirm" type="password" autoComplete="new-password" value={form.confirm}
                onChange={(e) => { setForm({ ...form, confirm: e.target.value }); clearFieldError('confirm') }} />
            </Field>
            <PublicButton type="submit" className={`${BTN_PRIMARY} mt-2`} busy={busy}>{busy ? '바꾸는 중…' : '비밀번호 바꾸기'}</PublicButton>
            <div className="flex items-center justify-between text-[15px]">
              <button type="button" onClick={backToInfo} className={TEXT_BTN}>정보 다시 입력</button>
              <button type="button" onClick={send} disabled={busy || resendLeft > 0}
                className={`inline-flex min-h-11 items-center rounded px-1 font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 disabled:cursor-not-allowed disabled:text-slate-500 disabled:no-underline ${FOCUS}`}>
                {resendLeft > 0 ? <>다시 받기 <span className="tabular-nums">({resendLeft}초)</span></> : '다시 받기'}
              </button>
            </div>
          </form>
        )}

        <p className="mt-8 flex flex-wrap items-center gap-x-2 border-t border-slate-200 pt-6 text-[16px] text-slate-600">
          비밀번호가 생각났나요?
          <Link to="/login" className={TEXT_LINK}>로그인</Link>
        </p>
      </main>
    </div>
  )
}
