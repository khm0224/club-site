import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { checkEmail, signupCompany, signupDriver, signupPersonal } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { Alert, Button, Field, Input, Logo } from '../components/common/ui'
import { bizFormat } from '../utils/format'

// 회원가입: 1) 유형 선택(회사/기사) → 2) 정보 입력
// 메인에서 /signup?role=COMPANY 또는 ?role=DRIVER 로 오면 유형이 미리 선택됩니다.
const EMPTY = {
  email: '', password: '', passwordConfirm: '', name: '', phone: '',
  // 약관 · 개인정보 동의 (필수, ver18 users 에 동의 시각 + 문구 버전 저장. 문구 원문 화면은 P1-6)
  agreeTerms: false, agreePrivacy: false,
  // 회사
  companyName: '', businessNumber: '', representativeName: '', companyPhone: '', address: '',
  // 기사
  mainLocation: '', licenseNumber: '', licenseExpiryDate: '', preferredStartTime: '', preferredEndTime: '',
}

const phoneFormat = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length < 4) return d
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`
  return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`
}

export default function SignupPage() {
  const [params, setParams] = useSearchParams()
  const role = params.get('role') // COMPANY | DRIVER | null
  const isShipper = role === 'COMPANY'
  const isPersonal = isShipper && params.get('type') === 'personal'
  const [form, setForm] = useState(EMPTY)
  const [emailState, setEmailState] = useState(null) // null | 'ok' | 'dup'
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }))
  const onChange = (e) => {
    const { name, value } = e.target
    if (name === 'email') setEmailState(null)
    if (name === 'phone' || name === 'companyPhone') return set(name, phoneFormat(value))
    if (name === 'businessNumber') return set(name, bizFormat(value))
    set(name, value)
  }

  const onCheckEmail = async () => {
    if (!form.email) return
    try {
      const res = await checkEmail(form.email.trim())
      setEmailState(res.data.exists ? 'dup' : 'ok')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const pwMismatch = form.passwordConfirm && form.password !== form.passwordConfirm

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (pwMismatch) return setError('비밀번호가 서로 다릅니다.')
    if (emailState === 'dup') return setError('이미 가입된 이메일입니다.')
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
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <Link to="/" className="mb-8 flex justify-center"><Logo /></Link>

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
                <button key={o.r} onClick={() => setParams({ role: o.r })}
                  className="group rounded-2xl p-6 text-left ring-1 ring-slate-200 transition-[background-color,box-shadow] motion-reduce:transition-none hover:bg-indigo-50/50 hover:ring-2 hover:ring-indigo-600">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-indigo-700 group-hover:bg-indigo-700 group-hover:text-white">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d={o.icon} /></svg>
                  </span>
                  <p className="mt-4 text-lg font-bold">{o.t}</p>
                  <p className="mt-1 text-sm text-slate-500">{o.d}</p>
                </button>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-slate-500">이미 계정이 있나요? <Link to="/login" className="font-semibold text-indigo-700">로그인</Link></p>
          </div>
        ) : (
          /* 2단계: 정보 입력 */
          <form onSubmit={onSubmit} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-indigo-700">{isShipper ? '화주' : '기사'} 회원가입</p>
                <h1 className="mt-1 text-2xl font-bold">정보를 입력해 주세요</h1>
              </div>
              <button type="button" onClick={() => setParams({})} className="text-sm font-semibold text-slate-500 hover:text-slate-800">유형 변경</button>
            </div>

            <div className="mt-6 space-y-6">
              <Alert>{error}</Alert>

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
                  error={emailState === 'dup' && '이미 가입된 이메일입니다.'}
                  hint={emailState === 'ok' ? '사용할 수 있는 이메일입니다.' : undefined}>
                  <div className="flex gap-2">
                    <Input name="email" type="email" value={form.email} onChange={onChange} onBlur={onCheckEmail} placeholder="name@company.com" required />
                    <Button type="button" variant="outline" className="shrink-0" onClick={onCheckEmail}>중복 확인</Button>
                  </div>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="비밀번호" required hint="8자 이상">
                    <Input name="password" type="password" minLength={8} value={form.password} onChange={onChange} required autoComplete="new-password" />
                  </Field>
                  <Field label="비밀번호 확인" required error={pwMismatch && '비밀번호가 서로 다릅니다.'}>
                    <Input name="passwordConfirm" type="password" value={form.passwordConfirm} onChange={onChange} required autoComplete="new-password" />
                  </Field>
                  <Field label={isShipper && !isPersonal ? '담당자 이름' : '이름'} required>
                    <Input name="name" value={form.name} onChange={onChange} required />
                  </Field>
                  <Field label="휴대폰 번호">
                    <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
                  </Field>
                </div>
              </section>

              {isShipper && !isPersonal && (
                <section className="space-y-4 border-t border-slate-100 pt-6">
                  <h2 className="text-sm font-bold text-slate-900">회사 정보</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="회사명" required><Input name="companyName" value={form.companyName} onChange={onChange} required /></Field>
                    <Field label="사업자등록번호" required><Input name="businessNumber" value={form.businessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" required /></Field>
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
                    <Field label="운전면허 번호" required><Input name="licenseNumber" value={form.licenseNumber} onChange={onChange} placeholder="11-23-456789-01" required /></Field>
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
                  ['agreeTerms', '이용약관에 동의합니다'],
                  ['agreePrivacy', '개인정보 수집 · 이용에 동의합니다'],
                ].map(([name, label]) => (
                  <label key={name} className="flex cursor-pointer items-center gap-2.5 text-[15px] text-slate-800">
                    <input
                      type="checkbox"
                      name={name}
                      checked={form[name]}
                      onChange={(e) => set(name, e.target.checked)}
                      required
                      className="h-5 w-5 shrink-0 rounded border-slate-400 accent-indigo-700"
                    />
                    <span><b className="font-semibold text-rose-600">(필수)</b> {label}</span>
                  </label>
                ))}
              </fieldset>

              <Button type="submit" className="w-full py-3" disabled={loading || !form.agreeTerms || !form.agreePrivacy}>{loading ? '가입 중…' : '회원가입'}</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
