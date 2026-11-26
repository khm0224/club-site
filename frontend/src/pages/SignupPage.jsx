import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { checkEmail, signupCompany, signupDriver, signupPersonal } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { Alert, FOCUS, Field, Input, Logo } from '../components/common/ui'
import PublicButton from '../components/auth/PublicButton'
import { AUTH_H1, AUTH_H2, AUTH_KICKER, AUTH_LEAD, BTN_OUTLINE, BTN_PRIMARY, INVALID_PH, TEXT_BTN, TEXT_LINK } from '../components/auth/publicLook'
import PolicyAgreeRow from '../components/account/PolicyAgreeRow'
import { DEMO_PASSWORD } from '../components/auth/demoAccounts'
import { saveSignup } from '../components/auth/demoRegistry'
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
  // 시연용: 로그인 화면의 가입 후보 카드를 눌러 오면 state.demo 에 채울 값이 실려 옴 (개발 서버의 그 판에서만 넘김). 처음 한 번만 씀
  const location = useLocation()
  const [demo] = useState(() => location.state?.demo ?? null)
  const [form, setForm] = useState(() => (demo
    // 가입 폼에 있는 칸만 받음. 약관 동의는 채우지 않음(직접 눌러야 함)
    ? { ...EMPTY, ...Object.fromEntries(Object.entries(demo).filter(([k]) => k in EMPTY && !k.startsWith('agree'))) }
    : EMPTY))
  const [emailState, setEmailState] = useState(null) // null | 'ok' | 'dup'
  const [fieldErrors, setFieldErrors] = useState({}) // 칸 오류 → 칸 아래 한 줄 (design.md 3.5)
  const [error, setError] = useState('') // 칸을 알 수 없는 서버 오류 → 제출 버튼 위 Alert
  const [loading, setLoading] = useState(false)
  const checkedEmail = useRef('') // 마지막으로 중복 확인을 보낸 이메일 (같은 값이면 다시 보내지 않음)
  const navigate = useNavigate()

  // 채워 온 이메일은 바로 중복 확인 (공용 DB라 누가 먼저 가입했을 수 있어, 제출하기 전에 보이게)
  useEffect(() => {
    const email = demo?.email
    if (!email) return undefined
    let alive = true
    checkedEmail.current = email
    checkEmail(email)
      .then((res) => { if (alive && checkedEmail.current === email) setEmailState(res.data.exists ? 'dup' : 'ok') })
      .catch(() => { if (checkedEmail.current === email) checkedEmail.current = '' })
    return () => { alive = false }
  }, [demo])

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
    if (loading) return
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
      // 개발 서버: 로그인 화면 시연용 판의 "만들어 둔 계정"에 보이게 적어 둠 (비밀번호는 저장하지 않고 시연 비밀번호였는지만)
      if (import.meta.env.DEV) {
        saveSignup({
          email: common.email, name: common.name.trim(), group: isShipper ? '화주' : '기사',
          desc: `새로 가입 · ${isPersonal ? '개인 화주' : isShipper ? form.companyName : '기사'}`,
          candidatePhone: demo?.phone, demoPassword: common.password === DEMO_PASSWORD,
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
    <div className="min-h-screen bg-white">
      {/* 공개 화면 머리줄 모양 (로고만 — 키보드 순서가 예전과 같게) */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
          <Link to="/" className={`inline-flex min-h-11 items-center rounded-md ${FOCUS}`}><Logo /></Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 pb-20 pt-12 sm:pt-16">

        {!role ? (
          /* 1단계: 유형 선택 */
          <div>
            <h1 className={AUTH_H1}>회원가입</h1>
            <p className={AUTH_LEAD}>어떤 회원으로 가입할지 선택해 주세요.</p>
            {/* 고르는 칸: 색 상자 없이 흰 바탕 + 회색 테두리 (마우스를 올리면 진한 테두리) */}
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {[
                { r: 'COMPANY', t: '화주', d: '운송 요청을 등록하고 진행 상황을 확인해요.' },
                { r: 'DRIVER', t: '기사', d: '내 차에 맞는 요청에 지원하고 운송해요.' },
              ].map((o) => (
                <button key={o.r} type="button" onClick={() => { resetChecks(); setParams({ role: o.r }) }}
                  className={`flex min-h-32 flex-col items-start rounded-xl border border-slate-300 bg-white p-6 text-left transition-colors motion-reduce:transition-none hover:border-slate-900 hover:bg-slate-50 ${FOCUS}`}>
                  <span className="text-xl font-bold text-slate-900">{o.t}</span>
                  <span className="mt-2 text-[16px] leading-relaxed text-slate-600">{o.d}</span>
                </button>
              ))}
            </div>
            <p className="mt-8 flex flex-wrap items-center gap-x-2 text-[16px] text-slate-600">이미 계정이 있나요? <Link to="/login" className={TEXT_LINK}>로그인</Link></p>
          </div>
        ) : (
          /* 2단계: 정보 입력 — 브라우저 기본 검사 말풍선 대신 칸 아래 한 줄(design.md 3.5) */
          <form onSubmit={onSubmit} noValidate className={INVALID_PH}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={AUTH_KICKER}>{isShipper ? '화주' : '기사'} 회원가입</p>
                <h1 className={`mt-2 ${AUTH_H1}`}>정보를 입력해 주세요</h1>
              </div>
              <button type="button" onClick={() => { resetChecks(); setParams({}) }} className={`${TEXT_BTN} shrink-0 text-[15px]`}>유형 변경</button>
            </div>
            {demo && <Alert type="info" quiet className="mt-5">시연용 값을 채워 두었어요. 약관에 동의하고 맨 아래 [회원가입]을 눌러 주세요.</Alert>}

            <div className="mt-10 space-y-10">
              {isShipper && (
                <fieldset>
                  <legend className={AUTH_H2}>가입 유형</legend>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {[['personal', '개인'], ['company', '회사']].map(([type, label]) => (
                      <label key={type} className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-300 px-4 py-2 text-[16px] font-semibold text-slate-900 has-checked:border-indigo-700 has-checked:bg-indigo-50">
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
                          className="h-5 w-5 accent-indigo-700"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <section className="space-y-5">
                <h2 className={AUTH_H2}>계정 정보</h2>
                <Field skin="public" label="이메일 (로그인 아이디)" required
                  error={fieldErrors.email || (emailState === 'dup' && MSG.emailDup)}
                  hint={emailState === 'ok' ? MSG.emailOk : undefined}>
                  <div className="flex gap-2">
                    <Input big name="email" type="email" value={form.email} onChange={onChange} onBlur={onCheckEmail} placeholder="name@company.com" />
                    <button type="button" className={`${BTN_OUTLINE} shrink-0`} onClick={onCheckEmail}>중복 확인</button>
                  </div>
                </Field>
                {/* 중복 확인 결과를 화면 낭독기가 읽도록 (눈에 보이는 문구는 칸 아래 한 줄) */}
                <p role="status" className="sr-only">{emailNote}</p>
                <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                  <Field skin="public" label="비밀번호" required hint="8자 이상" error={fieldErrors.password}>
                    <Input big name="password" type="password" value={form.password} onChange={onChange} autoComplete="new-password" />
                  </Field>
                  <Field skin="public" label="비밀번호 확인" required error={fieldErrors.passwordConfirm}>
                    <Input big name="passwordConfirm" type="password" value={form.passwordConfirm} onChange={onChange} onBlur={onConfirmBlur} autoComplete="new-password" />
                  </Field>
                  <Field skin="public" label={isShipper && !isPersonal ? '담당자 이름' : '이름'} required error={fieldErrors.name}>
                    <Input big name="name" value={form.name} onChange={onChange} />
                  </Field>
                  <Field skin="public" label="휴대폰 번호" error={fieldErrors.phone}>
                    <Input big name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
                  </Field>
                </div>
              </section>

              {isShipper && !isPersonal && (
                <section className="space-y-5 border-t border-slate-200 pt-10">
                  <h2 className={AUTH_H2}>회사 정보</h2>
                  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <Field skin="public" label="회사명" required error={fieldErrors.companyName}><Input big name="companyName" value={form.companyName} onChange={onChange} /></Field>
                    <Field skin="public" label="사업자등록번호" required error={fieldErrors.businessNumber}><Input big name="businessNumber" value={form.businessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" /></Field>
                    <Field skin="public" label="대표자명"><Input big name="representativeName" value={form.representativeName} onChange={onChange} /></Field>
                    <Field skin="public" label="회사 전화번호"><Input big name="companyPhone" value={form.companyPhone} onChange={onChange} inputMode="numeric" /></Field>
                  </div>
                  <Field skin="public" label="회사 주소"><Input big name="address" value={form.address} onChange={onChange} /></Field>
                </section>
              )}
              {role === 'DRIVER' && (
                <section className="space-y-5 border-t border-slate-200 pt-10">
                  <h2 className={AUTH_H2}>기사 정보</h2>
                  <p className="-mt-2 text-[15px] leading-relaxed text-slate-600">일하는 방식(직영 · 지입 · 개인 · 혼합)은 가입 후 인증할 때 선택해요. 차량은 인증 후 [차량 · 내 정보] 화면에서 등록합니다.</p>
                  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <Field skin="public" label="운전면허 번호" required error={fieldErrors.licenseNumber}><Input big name="licenseNumber" value={form.licenseNumber} onChange={onChange} placeholder="11-23-456789-01" /></Field>
                    <Field skin="public" label="면허 만료일"><Input big name="licenseExpiryDate" type="date" value={form.licenseExpiryDate} onChange={onChange} /></Field>
                    <Field skin="public" label="주 활동 지역"><Input big name="mainLocation" value={form.mainLocation} onChange={onChange} placeholder="예) 경기 남부" /></Field>
                    <Field skin="public" label="선호 시작 시간"><Input big name="preferredStartTime" type="time" value={form.preferredStartTime} onChange={onChange} /></Field>
                    <Field skin="public" label="선호 종료 시간"><Input big name="preferredEndTime" type="time" value={form.preferredEndTime} onChange={onChange} /></Field>
                  </div>
                </section>
              )}

              <div className="border-t border-slate-200 pt-10"><fieldset className="space-y-1">
                <legend className={`mb-3 ${AUTH_H2}`}>약관 동의</legend>
                {[
                  ['terms', 'agreeTerms', '이용약관에 동의합니다'],
                  ['privacy', 'agreePrivacy', '개인정보 수집 · 이용에 동의합니다'],
                ].map(([type, name, label]) => (
                  <PolicyAgreeRow
                    size="lg"
                    key={name}
                    type={type}
                    name={name}
                    label={label}
                    checked={form[name]}
                    onChange={(e) => { setForm((f) => ({ ...f, [name]: e.target.checked })); setError('') }}
                  />
                ))}
              </fieldset></div>

              {/* 칸을 알 수 없는 서버 오류 · 약관 미동의: 제출 버튼 바로 위. 칸은 늘 그려 두고 문구만 넣고 뺌 */}
              <div>
                <Alert live className="mb-4">{error}</Alert>
                <PublicButton type="submit" className={BTN_PRIMARY} busy={loading}>{loading ? '가입 중…' : '회원가입'}</PublicButton>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  )
}
