import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { checkEmail, signupCompany, signupDriver, signupPersonal } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { Alert, Button, FOCUS, Field, Input, Logo } from '../components/common/ui'
import PolicyAgreeRow from '../components/account/PolicyAgreeRow'
import LicenseScanButton from '../components/account/LicenseScanButton'
import { bizFormat } from '../utils/format'

// 회원가입: 1) 유형 선택(회사/기사) → 2) 정보 입력
// 메인에서 /signup?role=COMPANY 또는 ?role=DRIVER 로 오면 유형이 미리 선택됩니다. (소문자로 와도 대문자로 고침)
const EMPTY = {
  email: '', password: '', passwordConfirm: '', name: '', phone: '',
  // 약관 · 개인정보 동의 (필수, users 에 동의 시각 + 문구 버전 저장. 원문은 PolicyAgreeRow 의 [보기])
  agreeTerms: false, agreePrivacy: false,
  // 회사
  companyName: '', businessNumber: '', representativeName: '', companyPhone: '', address: '',
  // 기사
  mainLocation: '', licenseNumber: '', licenseExpiryDate: '', preferredStartTime: '', preferredEndTime: '',
}
const ROLES = ['COMPANY', 'DRIVER']

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MSG = {
  emailEmpty: '이메일을 입력해 주세요.',
  emailFormat: '이메일 형식이 올바르지 않습니다.',
  emailDup: '이미 가입된 이메일입니다.',
  emailOk: '사용할 수 있는 이메일입니다.',
  emailCheckFail: '중복 확인에 실패했습니다. 다시 눌러 주세요.',
  pwEmpty: '비밀번호를 입력해 주세요.',
  pwShort: '비밀번호는 8자 이상이어야 합니다.',
  pcEmpty: '비밀번호를 한 번 더 입력해 주세요.',
  pcMismatch: '비밀번호가 서로 다릅니다.',
}

// 서버 문구 → 칸 (화면 순서대로. 단어가 여러 개 들어 있으면 위쪽 칸이 먼저)
const SERVER_FIELD = [
  ['email', '이메일'],
  ['password', '비밀번호'],
  ['name', '이름'],
  ['phone', '연락처'],
  ['companyName', '회사명'],
  ['businessNumber', '사업자등록번호'],
  ['licenseNumber', '운전면허'],
]

// 휴대폰: 010-1234-5678
const phoneFormat = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length < 4) return d
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`
  return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`
}

// 회사 전화: 대표번호(15xx · 16xx · 18xx) 1588-1234 / 서울 02-123-4567 · 02-1234-5678 / 그 밖은 휴대폰과 같은 방식(031-123-4567)
const companyPhoneFormat = (v) => {
  const d = v.replace(/\D/g, '')
  if (/^1[568]/.test(d)) {
    const x = d.slice(0, 8)
    return x.length > 4 ? `${x.slice(0, 4)}-${x.slice(4)}` : x
  }
  if (d.startsWith('02')) {
    const rest = d.slice(2, 10)
    if (!rest) return d
    if (rest.length <= 3) return `02-${rest}`
    if (rest.length < 8) return `02-${rest.slice(0, 3)}-${rest.slice(3)}`
    return `02-${rest.slice(0, 4)}-${rest.slice(4)}`
  }
  return phoneFormat(d)
}

export default function SignupPage() {
  const [params, setParams] = useSearchParams()
  const rawRole = params.get('role')
  const upperRole = rawRole?.toUpperCase()
  const role = ROLES.includes(upperRole) ? upperRole : null // COMPANY | DRIVER | null(유형 선택)
  const isShipper = role === 'COMPANY'
  const isPersonal = isShipper && params.get('type') === 'personal'
  const [form, setForm] = useState(EMPTY)
  const [emailState, setEmailState] = useState(null) // null | 'ok' | 'dup'
  const [fieldErrors, setFieldErrors] = useState({}) // 칸 오류 → 칸 아래 한 줄 (design.md 3.5)
  const [error, setError] = useState('') // 칸을 알 수 없는 서버 오류 → 제출 버튼 위 Alert
  const [loading, setLoading] = useState(false)
  const [scanBusy, setScanBusy] = useState(false)
  const [scanNote, setScanNote] = useState('')
  const checkedEmail = useRef('') // 마지막으로 중복 확인을 보낸 이메일 (같은 값이면 다시 보내지 않음)
  const navigate = useNavigate()

  // ?role=company → ?role=COMPANY, 모르는 값은 지우고 유형 선택으로
  useEffect(() => {
    if (rawRole === null || rawRole === role) return
    const next = new URLSearchParams(params)
    if (role) next.set('role', role)
    else next.delete('role')
    setParams(next, { replace: true })
  }, [rawRole, role, params, setParams])

  const onChange = (e) => {
    const { name, value } = e.target
    const v = name === 'phone' ? phoneFormat(value)
      : name === 'companyPhone' ? companyPhoneFormat(value)
      : name === 'businessNumber' ? bizFormat(value)
      : value
    setForm((f) => ({ ...f, [name]: v }))
    if (name === 'licenseNumber') setScanNote('')

    if (name === 'email') {
      // 이메일을 고치면 이전 확인 결과는 바로 지움 (늦게 온 응답도 버림)
      setEmailState(null)
      checkedEmail.current = ''
    }
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (name !== 'passwordConfirm') delete next[name]
      // 비밀번호 확인: 불일치 문구는 칸을 벗어날 때 띄우고, 띄운 뒤에는 두 값이 같아지면 바로 지움
      const pw = name === 'password' ? v : form.password
      const pc = name === 'passwordConfirm' ? v : form.passwordConfirm
      if (prev.passwordConfirm === MSG.pcMismatch) {
        if (!pc || pw === pc) delete next.passwordConfirm
      } else if (name === 'passwordConfirm') {
        delete next.passwordConfirm
      }
      return next
    })
  }

  // 유형을 바꾸면 이전 오류 · 중복 확인 결과를 모두 지움 (다른 유형 갔다 와도 남지 않게)
  const resetChecks = () => {
    setFieldErrors({})
    setError('')
    setEmailState(null)
    checkedEmail.current = ''
  }

  const onConfirmBlur = () => {
    if (form.passwordConfirm && form.password !== form.passwordConfirm) {
      setFieldErrors((prev) => ({ ...prev, passwordConfirm: MSG.pcMismatch }))
    }
  }

  // 칸을 벗어날 때 + 중복 확인 버튼: 같은 이메일은 한 번만 요청
  const onCheckEmail = async () => {
    const email = form.email.trim()
    if (!email) return
    if (!EMAIL_RE.test(email)) {
      setFieldErrors((prev) => ({ ...prev, email: MSG.emailFormat }))
      return
    }
    if (checkedEmail.current === email) return
    checkedEmail.current = email
    // 이전 "확인 실패" 문구는 다시 확인할 때 지움
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.email
      return next
    })
    try {
      const res = await checkEmail(email)
      if (checkedEmail.current !== email) return // 그 사이 이메일을 고침
      setEmailState(res.data.exists ? 'dup' : 'ok')
    } catch {
      if (checkedEmail.current !== email) return
      checkedEmail.current = '' // 실패하면 다시 확인할 수 있게
      setFieldErrors((prev) => ({ ...prev, email: MSG.emailCheckFail }))
    }
  }

  // 화면 순서대로 검사 (객체 순서 = 칸 순서 → 첫 칸에 포커스)
  const validate = () => {
    const errs = {}
    const email = form.email.trim()
    if (!email) errs.email = MSG.emailEmpty
    else if (!EMAIL_RE.test(email)) errs.email = MSG.emailFormat
    else if (emailState === 'dup') errs.email = MSG.emailDup
    if (!form.password) errs.password = MSG.pwEmpty
    else if (form.password.length < 8) errs.password = MSG.pwShort
    if (!form.passwordConfirm) errs.passwordConfirm = MSG.pcEmpty
    else if (form.password !== form.passwordConfirm) errs.passwordConfirm = MSG.pcMismatch
    if (!form.name.trim()) errs.name = isShipper && !isPersonal ? '담당자 이름을 입력해 주세요.' : '이름을 입력해 주세요.'
    // 형식 문구는 백엔드 DTO 검사 문구와 같게
    if (form.phone && !/^01\d-\d{3,4}-\d{4}$/.test(form.phone)) errs.phone = '연락처는 010-1234-5678 형식으로 입력해 주세요.'
    if (isShipper && !isPersonal) {
      if (!form.companyName.trim()) errs.companyName = '회사명을 입력해 주세요.'
      if (!form.businessNumber.trim()) errs.businessNumber = '사업자등록번호를 입력해 주세요.'
      else if (!/^\d{3}-\d{2}-\d{5}$/.test(form.businessNumber)) errs.businessNumber = '사업자등록번호는 000-00-00000 형식으로 입력해 주세요.'
    }
    if (role === 'DRIVER' && !form.licenseNumber.trim()) errs.licenseNumber = '운전면허 번호를 입력해 주세요.'
    return errs
  }

  // 오류 문구를 칸에 붙인 뒤(aria-describedby 연결까지 끝난 다음) 포커스
  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    const first = Object.keys(errs)[0]
    if (first) formEl.elements.namedItem(first)?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (loading || scanBusy) return
    const formEl = e.currentTarget
    setError('')
    const errs = validate()
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)
    if (!form.agreeTerms || !form.agreePrivacy) return setError('이용약관과 개인정보 수집 · 이용에 동의해 주세요.')

    setLoading(true)
    const common = {
      email: form.email.trim(), password: form.password, name: form.name, phone: form.phone,
      agreeTerms: form.agreeTerms, agreePrivacy: form.agreePrivacy,
    }
    const orNull = (v) => (v === '' ? null : v)
    try {
      if (isPersonal) {
        await signupPersonal(common)
      } else if (isShipper) {
        await signupCompany({
          ...common,
          companyName: form.companyName, businessNumber: form.businessNumber,
          representativeName: orNull(form.representativeName), companyPhone: orNull(form.companyPhone), address: orNull(form.address),
        })
      } else {
        await signupDriver({
          ...common,
          mainLocation: orNull(form.mainLocation), licenseNumber: form.licenseNumber,
          licenseExpiryDate: orNull(form.licenseExpiryDate),
          preferredStartTime: orNull(form.preferredStartTime), preferredEndTime: orNull(form.preferredEndTime),
        })
      }
      navigate('/login?joined=1', { replace: true })
    } catch (err) {
      const msg = errorMessage(err)
      // 서버는 칸 이름 없이 문구만 보냄 → 문구 속 단어로 칸을 찾고(지금 화면에 있는 칸만), 못 찾으면 Alert
      const field = SERVER_FIELD.find(([name, word]) => msg.includes(word) && formEl.elements.namedItem(name))?.[0]
      if (field) {
        if (field === 'email' && msg === MSG.emailDup) setEmailState('dup')
        showFieldErrors(formEl, { [field]: msg })
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  const emailNote = emailState === 'dup' ? MSG.emailDup : emailState === 'ok' ? MSG.emailOk : ''

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-8 flex justify-center">
          <Link to="/" className={`rounded-lg ${FOCUS}`}><Logo /></Link>
        </div>

        {!role ? (
          /* 1단계: 유형 선택 */
          <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
            <h1 className="text-2xl font-bold">회원가입</h1>
            <p className="mt-1 text-sm text-slate-500">어떤 회원으로 가입할지 선택해 주세요.</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { r: 'COMPANY', t: '화주', d: '운송 요청을 등록하고 진행 상황을 확인해요.', icon: 'M4 21V7l8-4 8 4v14M9 21v-6h6v6' },
                { r: 'DRIVER', t: '기사', d: '내 차량에 맞는 요청을 수락하고 운송해요.', icon: 'M3 7h13v10H3zM16 10h4l1 3v4h-5' },
              ].map((o) => (
                <button key={o.r} type="button" onClick={() => { resetChecks(); setParams({ role: o.r }) }}
                  className={`group rounded-2xl p-6 text-left ring-1 ring-slate-200 transition-[background-color,box-shadow] motion-reduce:transition-none hover:bg-indigo-50/50 hover:ring-2 hover:ring-indigo-600 ${FOCUS}`}>
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-indigo-700 group-hover:bg-indigo-700 group-hover:text-white">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={o.icon} /></svg>
                  </span>
                  <p className="mt-4 text-lg font-bold">{o.t}</p>
                  <p className="mt-1 text-sm text-slate-500">{o.d}</p>
                </button>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-slate-500">이미 계정이 있나요? <Link to="/login" className={`rounded font-semibold text-indigo-700 ${FOCUS}`}>로그인</Link></p>
          </div>
        ) : (
          /* 2단계: 정보 입력 — 브라우저 기본 검사 말풍선 대신 칸 아래 한 줄(design.md 3.5) */
          <form onSubmit={onSubmit} noValidate className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-indigo-700">{isShipper ? '화주' : '기사'} 회원가입</p>
                <h1 className="mt-1 text-2xl font-bold">정보를 입력해 주세요</h1>
              </div>
              <button type="button" onClick={() => { resetChecks(); setParams({}) }} className={`rounded text-sm font-semibold text-slate-500 hover:text-slate-800 ${FOCUS}`}>유형 변경</button>
            </div>

            <div className="mt-6 space-y-6">
              {isShipper && (
                <fieldset>
                  <legend className="text-sm font-bold text-slate-900">가입 유형</legend>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {[['personal', '개인'], ['company', '회사']].map(([type, label]) => (
                      <label key={type} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 font-semibold has-checked:border-indigo-600 has-checked:bg-indigo-50">
                        <input
                          type="radio"
                          name="signupType"
                          checked={isPersonal === (type === 'personal')}
                          disabled={loading}
                          onChange={() => {
                            setError('')
                            setFieldErrors({})
                            setParams({ role, type })
                          }}
                          className="accent-indigo-700"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <section className="space-y-4">
                <h2 className="text-sm font-bold text-slate-900">계정 정보</h2>
                <Field label="이메일 (로그인 아이디)" required
                  error={fieldErrors.email || (emailState === 'dup' && MSG.emailDup)}
                  hint={emailState === 'ok' ? MSG.emailOk : undefined}>
                  <div className="flex gap-2">
                    <Input name="email" type="email" value={form.email} onChange={onChange} onBlur={onCheckEmail} placeholder="name@company.com" />
                    <Button type="button" variant="outline" className="shrink-0" onClick={onCheckEmail}>중복 확인</Button>
                  </div>
                </Field>
                {/* 중복 확인 결과를 화면 낭독기가 읽도록 (눈에 보이는 문구는 칸 아래 한 줄) */}
                <p role="status" className="sr-only">{emailNote}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="비밀번호" required hint="8자 이상" error={fieldErrors.password}>
                    <Input name="password" type="password" value={form.password} onChange={onChange} autoComplete="new-password" />
                  </Field>
                  <Field label="비밀번호 확인" required error={fieldErrors.passwordConfirm}>
                    <Input name="passwordConfirm" type="password" value={form.passwordConfirm} onChange={onChange} onBlur={onConfirmBlur} autoComplete="new-password" />
                  </Field>
                  <Field label={isShipper && !isPersonal ? '담당자 이름' : '이름'} required error={fieldErrors.name}>
                    <Input name="name" value={form.name} onChange={onChange} />
                  </Field>
                  <Field label="휴대폰 번호" error={fieldErrors.phone}>
                    <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
                  </Field>
                </div>
              </section>

              {isShipper && !isPersonal && (
                <section className="space-y-4 border-t border-slate-100 pt-6">
                  <h2 className="text-sm font-bold text-slate-900">회사 정보</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="회사명" required error={fieldErrors.companyName}><Input name="companyName" value={form.companyName} onChange={onChange} /></Field>
                    <Field label="사업자등록번호" required error={fieldErrors.businessNumber}><Input name="businessNumber" value={form.businessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" /></Field>
                    <Field label="대표자명"><Input name="representativeName" value={form.representativeName} onChange={onChange} /></Field>
                    <Field label="회사 전화번호"><Input name="companyPhone" value={form.companyPhone} onChange={onChange} inputMode="numeric" /></Field>
                  </div>
                  <Field label="회사 주소"><Input name="address" value={form.address} onChange={onChange} /></Field>
                </section>
              )}
              {role === 'DRIVER' && (
                <section className="space-y-4 border-t border-slate-100 pt-6">
                  <h2 className="text-sm font-bold text-slate-900">기사 정보</h2>
                  <p className="-mt-2 text-xs text-slate-500">일하는 방식(직영 · 지입 · 개인 · 혼합)은 가입 후 인증할 때 선택해요. 차량은 인증 후 [차량 · 내 정보] 화면에서 등록합니다.</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="운전면허 번호" required error={fieldErrors.licenseNumber} hint={scanNote || '면허증 스캔으로 번호를 자동 입력할 수 있어요.'}>
                      <div className="relative">
                        <Input name="licenseNumber" value={form.licenseNumber} onChange={onChange} placeholder="11-23-456789-01" className="pr-14" disabled={scanBusy} />
                        <LicenseScanButton disabled={loading} onBusyChange={setScanBusy} onRecognized={(number) => {
                          setForm((f) => ({ ...f, licenseNumber: number }))
                          setFieldErrors((prev) => { const next = { ...prev }; delete next.licenseNumber; return next })
                          setScanNote('면허번호가 자동 입력되었습니다. 번호를 확인하고 필요하면 수정해 주세요.')
                        }} />
                      </div>
                    </Field>
                    <Field label="면허 만료일"><Input name="licenseExpiryDate" type="date" value={form.licenseExpiryDate} onChange={onChange} /></Field>
                    <Field label="주 활동 지역"><Input name="mainLocation" value={form.mainLocation} onChange={onChange} placeholder="예) 경기 남부" /></Field>
                    <Field label="선호 시작 시간"><Input name="preferredStartTime" type="time" value={form.preferredStartTime} onChange={onChange} /></Field>
                    <Field label="선호 종료 시간"><Input name="preferredEndTime" type="time" value={form.preferredEndTime} onChange={onChange} /></Field>
                  </div>
                </section>
              )}

              <fieldset className="space-y-2.5 border-t border-slate-100 pt-6">
                <legend className="mb-2 text-sm font-bold text-slate-900">약관 동의</legend>
                {[
                  ['terms', 'agreeTerms', '이용약관에 동의합니다'],
                  ['privacy', 'agreePrivacy', '개인정보 수집 · 이용에 동의합니다'],
                ].map(([type, name, label]) => (
                  <PolicyAgreeRow
                    key={name}
                    type={type}
                    name={name}
                    label={label}
                    checked={form[name]}
                    onChange={(e) => { setForm((f) => ({ ...f, [name]: e.target.checked })); setError('') }}
                  />
                ))}
              </fieldset>

              {/* 칸을 알 수 없는 서버 오류 · 약관 미동의: 제출 버튼 바로 위. 칸은 늘 그려 두고 문구만 넣고 뺌 */}
              <div>
                <Alert live className="mb-4">{error}</Alert>
                <Button type="submit" size="lg" className="w-full" busy={loading}>{loading ? '가입 중…' : '회원가입'}</Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
