import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { login } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { loginSuccess } from '../store/userSlice'
import { homeOf } from '../utils/routes'
import { Alert, Button, Field, Input, FOCUS } from '../components/common/ui'
import PublicHeader from '../components/layout/PublicHeader'

/**
 * 로그인 뒤 돌아갈 곳 (ProtectedRoute 가 넘긴 from).
 * from 은 { pathname, search, state } 또는 예전 형식인 경로 문자열.
 * 사이트 안 경로('/'로 시작하고 '//' · '/\'로 시작하지 않음)일 때만 그대로 쓰고, 아니면 '/'.
 * from 이 아예 없으면 null → 역할별 홈으로.
 */
function backTarget(from) {
  if (from == null) return null
  const pathname = typeof from === 'string' ? from : from.pathname
  const safe = typeof pathname === 'string' && pathname.startsWith('/') && !pathname.startsWith('//') && !pathname.startsWith('/\\')
  if (!safe) return { to: '/', state: undefined }
  const search = typeof from === 'object' && typeof from.search === 'string' && from.search.startsWith('?') ? from.search : ''
  return { to: `${pathname}${search}`, state: typeof from === 'object' ? from.state : undefined }
}

// 빈 칸 검사 (화면 순서대로 → 첫 오류 칸에 포커스)
const REQUIRED = [
  ['email', '이메일을 입력해 주세요.'],
  ['password', '비밀번호를 입력해 주세요.'],
]

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState({}) // 칸 오류 (빈 칸) → 칸 아래 한 줄
  const [error, setError] = useState('') // 서버 오류 (비밀번호 틀림 등) → 분홍 Alert
  const [loading, setLoading] = useState(false)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const hasError = !!error || Object.keys(fieldErrors).length > 0

  const onChange = (e) => {
    const { name, value } = e.target
    setForm({ ...form, [name]: value })
    if (fieldErrors[name]) {
      const rest = { ...fieldErrors }
      delete rest[name]
      setFieldErrors(rest)
    }
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    setError('')
    const empty = REQUIRED.filter(([k]) => !form[k].trim())
    setFieldErrors(Object.fromEntries(empty))
    if (empty.length) {
      (empty[0][0] === 'email' ? emailRef : passwordRef).current?.focus()
      return
    }
    setLoading(true)
    try {
      const res = await login(form.email.trim(), form.password)
      dispatch(loginSuccess(res.data))
      const back = backTarget(location.state?.from)
      if (back) navigate(back.to, { replace: true, state: back.state })
      else navigate(homeOf(res.data.userType), { replace: true })
    } catch (err) {
      setError(errorMessage(err, '이메일 또는 비밀번호를 확인해 주세요.'))
      emailRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[22.5rem] px-4 pb-16 pt-14 sm:pt-20">
        <h1 className="text-2xl font-bold text-slate-900">로그인</h1>
        <p className="mt-1.5 text-[15px] text-slate-600">화주, 기사 모두 가입한 이메일로 로그인해요.</p>

        <form onSubmit={onSubmit} className="mt-8" noValidate>
          {/* 서버 오류 칸은 늘 그려 둠(문구만 넣고 뺌). 간격 묶음 밖이라 비어 있을 때 여백이 생기지 않음 */}
          <Alert live className="mb-4">{error}</Alert>
          <div className="space-y-4">
            {!hasError && params.get('expired') && <Alert type="info">로그인이 만료되었습니다. 다시 로그인해 주세요.</Alert>}
            {!hasError && params.get('joined') && <Alert type="success">회원가입이 완료되었습니다. 로그인해 주세요.</Alert>}
            {!hasError && params.get('reset') && <Alert type="success">비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.</Alert>}
            {!hasError && params.get('withdrawn') && <Alert type="success">탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.</Alert>}
            <Field label="이메일" error={fieldErrors.email}>
              <Input ref={emailRef} name="email" type="email" autoComplete="email" placeholder="name@company.com" value={form.email} onChange={onChange} required />
            </Field>
            <Field label="비밀번호" error={fieldErrors.password}>
              <Input ref={passwordRef} name="password" type="password" autoComplete="current-password" placeholder="비밀번호 입력" value={form.password} onChange={onChange} required />
            </Field>
            <p className="-mt-2 text-right text-[14px]">
              <Link to="/password-reset" className={`rounded font-semibold text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline ${FOCUS}`}>비밀번호 찾기</Link>
            </p>
            <Button type="submit" size="lg" className="mt-6 w-full" busy={loading}>{loading ? '로그인 중…' : '로그인'}</Button>
          </div>
        </form>

        <p className="mt-6 border-t border-slate-200 pt-6 text-sm text-slate-600">
          아직 계정이 없나요?{' '}
          <Link to="/signup" className={`rounded font-semibold text-indigo-700 underline-offset-4 hover:underline ${FOCUS}`}>회원가입</Link>
        </p>

        {import.meta.env.DEV && (
          // 시연용 계정 (docs/웹테스트.md · postman테스트.md 로 ver2 DB 에 만든 계정). 개발 서버에서만 보임
          <div className="mt-8 rounded-lg bg-page px-4 py-3 text-xs leading-relaxed text-slate-600">
            <p>시연용 계정 · 비밀번호는 모두 <b className="font-semibold text-slate-800">password123</b></p>
            <ul className="mt-1.5 space-y-0.5">
              <li>기사: choi@test.com (직영) · kim@test.com (지입) · new@test.com (인증 전)</li>
              <li>화주: hwaju@test.com (회사) · park@test.com (개인)</li>
            </ul>
          </div>
        )}
      </main>
    </div>
  )
}
