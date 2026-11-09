import { useState } from 'react'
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

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await login(form.email.trim(), form.password)
      dispatch(loginSuccess(res.data))
      const back = backTarget(location.state?.from)
      if (back) navigate(back.to, { replace: true, state: back.state })
      else navigate(homeOf(res.data.userType), { replace: true })
    } catch (err) {
      setError(errorMessage(err, '이메일 또는 비밀번호를 확인해 주세요.'))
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

        <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
          {params.get('expired') && <Alert type="info">로그인이 만료되었습니다. 다시 로그인해 주세요.</Alert>}
          {params.get('joined') && <Alert type="success">회원가입이 완료되었습니다. 로그인해 주세요.</Alert>}
          <Alert>{error}</Alert>
          <Field label="이메일">
            <Input name="email" type="email" autoComplete="email" placeholder="name@company.com" value={form.email} onChange={onChange} required />
          </Field>
          <Field label="비밀번호">
            <Input name="password" type="password" autoComplete="current-password" placeholder="비밀번호 입력" value={form.password} onChange={onChange} required />
          </Field>
          <Button type="submit" size="lg" className="mt-6 w-full" disabled={loading}>{loading ? '로그인 중…' : '로그인'}</Button>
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
