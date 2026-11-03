import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { login } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { loginSuccess } from '../store/userSlice'
import { homeOf } from '../components/layout/ProtectedRoute'
import { Alert, Button, Field, Input, Logo } from '../components/common/ui'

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
      navigate(location.state?.from ?? homeOf(res.data.userType), { replace: true })
    } catch (err) {
      setError(errorMessage(err, '이메일 또는 비밀번호를 확인해 주세요.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex justify-center"><Logo /></Link>
        <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
          <h1 className="text-2xl font-bold">로그인</h1>
          <p className="mt-1 text-sm text-slate-500">가입한 이메일로 로그인하세요.</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {params.get('expired') && <Alert type="info">로그인이 만료되었습니다. 다시 로그인해 주세요.</Alert>}
            {params.get('joined') && <Alert type="success">회원가입이 완료되었습니다. 로그인해 주세요.</Alert>}
            <Alert>{error}</Alert>
            <Field label="이메일">
              <Input name="email" type="email" autoComplete="email" placeholder="name@company.com" value={form.email} onChange={onChange} required />
            </Field>
            <Field label="비밀번호">
              <Input name="password" type="password" autoComplete="current-password" placeholder="비밀번호" value={form.password} onChange={onChange} required />
            </Field>
            <Button type="submit" className="w-full py-3" disabled={loading}>{loading ? '로그인 중…' : '로그인'}</Button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">
            아직 계정이 없나요? <Link to="/signup" className="font-semibold text-indigo-700">회원가입</Link>
          </p>
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">테스트 계정 (SEED_ENABLED=true): company1@test.com / driver1@test.com · 비밀번호 test1234!</p>
      </div>
    </div>
  )
}
