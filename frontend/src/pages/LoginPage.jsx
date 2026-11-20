import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useCookies } from 'react-cookie'
import { login } from '../api/authApi'
import { errorMessage } from '../api/axios'
import { loginSuccess } from '../store/userSlice'
import { homeOf } from '../utils/routes'
import { Alert, Button, Field, Input, FOCUS } from '../components/common/ui'
import PublicHeader from '../components/layout/PublicHeader'
import { ExistingAccounts, SignupCandidates } from '../components/auth/DemoAccountPanels'
import { DEMO_PASSWORD } from '../components/auth/demoAccounts'
import { readAuthFailure, clearAuthFailure, authFailureMessage } from '../utils/authFailure'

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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/ // 회원가입 · 내 정보와 같은 식
const EMAIL_FORMAT = '이메일 형식이 올바르지 않습니다.'

// 빈 칸 검사 (화면 순서대로 → 첫 오류 칸에 포커스)
const REQUIRED = [
  ['email', '이메일을 입력해 주세요.'],
  ['password', '비밀번호를 입력해 주세요.'],
]

/*
 * 이메일 저장 쿠키 (C1): 이메일만, 30일. 비밀번호 · 토큰은 저장하지 않음
 * 화면이 읽어서 칸을 채워야 하므로 httpOnly 가 아님 (이메일은 비밀이 아님). https 에서는 Secure
 */
const SAVED_EMAIL = 'savedEmail'
const SAVED_EMAIL_OPT = { path: '/', maxAge: 60 * 60 * 24 * 30, sameSite: 'lax', secure: window.location.protocol === 'https:' }

// 시연용 계정 판: 개발 서버(npm run dev)에서만 보임 — 빌드한 화면에는 없음
const DEMO = import.meta.env.DEV

export default function LoginPage() {
  const [cookies, setCookie, removeCookie] = useCookies([SAVED_EMAIL])
  // 저장된 이메일이 있으면 칸을 채우고 체크도 켜 둠
  const savedEmail = typeof cookies[SAVED_EMAIL] === 'string' ? cookies[SAVED_EMAIL] : ''
  const [form, setForm] = useState({ email: savedEmail, password: '' })
  const [saveEmail, setSaveEmail] = useState(!!savedEmail)
  const [fieldErrors, setFieldErrors] = useState({}) // 칸 오류 (빈 칸) → 칸 아래 한 줄
  const [error, setError] = useState('') // 서버 오류 (비밀번호 틀림 등) → 분홍 Alert
  const [loading, setLoading] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false) // 좁은 화면: 시연용 계정 판 펼침 (넓은 화면은 양옆에 늘 보임)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const dispatch = useDispatch()
  const user = useSelector((s) => s.user)
  const [leaving, setLeaving] = useState(false) // 방금 이 화면에서 로그인함 → 돌아갈 곳으로 직접 이동 (아래 자동 이동이 가로채지 않게)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [authFailure] = useState(() => readAuthFailure())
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

  // 시연용 계정을 누르면 두 칸을 채우고 비밀번호 칸으로 → Enter 한 번이면 로그인 (자동 로그인은 안 함)
  const fillDemo = (email) => {
    setForm({ email, password: DEMO_PASSWORD })
    setFieldErrors({})
    setError('')
    passwordRef.current?.focus()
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
    if (!EMAIL_RE.test(form.email.trim())) {
      setFieldErrors({ email: EMAIL_FORMAT })
      emailRef.current?.focus()
      return
    }
    setLoading(true)
    try {
      const email = form.email.trim()
      const res = await login(email, form.password)
      // 이메일 저장 (C1): 성공한 이메일만. 체크를 풀고 로그인하면 지움
      if (saveEmail) setCookie(SAVED_EMAIL, email, SAVED_EMAIL_OPT)
      else removeCookie(SAVED_EMAIL, { path: '/' })
      setLeaving(true)
      dispatch(loginSuccess(res.data))
      clearAuthFailure()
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

  // 이미 로그인한 채로 /login 에 들어오면 폼 대신 자기 홈으로
  if (user && !leaving) return <Navigate to={homeOf(user.userType)} replace />

  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />
      {/* 넓은 화면(xl): 왼쪽 만들어 둔 계정 · 가운데 로그인 · 오른쪽 가입 가능한 계정. 읽는 순서는 로그인 먼저 */}
      <div className="mx-auto w-full max-w-[90rem] px-4 xl:grid xl:grid-cols-[1fr_22.5rem_1fr] xl:gap-12 xl:px-8">
      <main className="mx-auto w-full max-w-[22.5rem] pb-16 pt-14 sm:pt-20 xl:col-start-2 xl:row-start-1">
        <h1 className="text-2xl font-bold text-slate-900">로그인</h1>
        <p className="mt-1.5 text-[15px] text-slate-600">화주, 기사 모두 가입한 이메일로 로그인해요.</p>

        <form onSubmit={onSubmit} className="mt-8" noValidate>
          {/* 서버 오류 칸은 늘 그려 둠(문구만 넣고 뺌). 간격 묶음 밖이라 비어 있을 때 여백이 생기지 않음 */}
          <Alert live className="mb-4">{error}</Alert>
          <div className="space-y-4">
            {!hasError && params.get('expired') && <Alert type="info">
              {authFailure ? authFailureMessage(authFailure.reason) : '로그인 상태를 확인할 수 없어요.'} 다시 로그인해 주세요.
            </Alert>}
            {/* 개발용 진단 박스(어떤 API · 사유 코드). 다른 곳 로그인으로 풀린 것은 흔하고 이유가 분명해서 위 안내 문구만 보임 */}
            {DEMO && params.get('expired') && authFailure && authFailure.reason !== 'TOKEN_VERSION_CHANGED' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                <p className="font-semibold">로그인 해제 진단</p>
                <p className="mt-1 break-all">{authFailure.method} {authFailure.path} · 401</p>
                <p>{authFailure.reason} · {new Date(authFailure.at).toLocaleTimeString('ko-KR')}</p>
              </div>
            )}
            {!hasError && params.get('joined') && <Alert type="success">회원가입이 완료되었습니다. 로그인해 주세요.</Alert>}
            {!hasError && params.get('reset') && <Alert type="success">비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.</Alert>}
            {!hasError && params.get('withdrawn') && <Alert type="success">탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.</Alert>}
            <Field label="이메일" error={fieldErrors.email}>
              <Input ref={emailRef} name="email" type="email" autoComplete="email" placeholder="name@company.com" value={form.email} onChange={onChange} required />
            </Field>
            <Field label="비밀번호" error={fieldErrors.password}>
              <Input ref={passwordRef} name="password" type="password" autoComplete="current-password" placeholder="비밀번호 입력" value={form.password} onChange={onChange} required />
            </Field>
            <div className="-mt-1 flex items-center justify-between gap-3 text-[14px]">
              {/* C1: 기본 해제 (공용 PC에 남의 이메일이 남지 않게). 로그인에 성공했을 때만 저장 */}
              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" name="saveEmail" checked={saveEmail} onChange={(e) => setSaveEmail(e.target.checked)} className="h-4 w-4 accent-indigo-700" />
                이메일 저장
              </label>
              <Link to="/password-reset" className={`rounded font-semibold text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline ${FOCUS}`}>비밀번호 찾기</Link>
            </div>
            <Button type="submit" size="lg" className="mt-6 w-full" busy={loading}>{loading ? '로그인 중…' : '로그인'}</Button>
          </div>
        </form>

        <p className="mt-6 border-t border-slate-200 pt-6 text-sm text-slate-600">
          아직 계정이 없나요?{' '}
          <Link to="/signup" className={`rounded font-semibold text-indigo-700 underline-offset-4 hover:underline ${FOCUS}`}>회원가입</Link>
        </p>

        {/* 좁은 화면: 버튼으로 펼침 → 두 판을 아래에 세로로 */}
        {DEMO && (
          <div className="mt-8 xl:hidden">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              aria-expanded={demoOpen}
              aria-controls="demo-accounts"
              onClick={() => setDemoOpen((v) => !v)}
            >
              {demoOpen ? '시연용 계정 닫기' : '시연용 계정 보기'}
            </Button>
            {demoOpen && (
              <div id="demo-accounts" className="mt-3 space-y-4">
                <ExistingAccounts picked={form.email} onPick={fillDemo} />
                <SignupCandidates />
              </div>
            )}
          </div>
        )}
      </main>

      {/* 넓은 화면: 양옆에 늘 보임 */}
      {DEMO && (
        <>
          <aside className="hidden pb-16 pt-14 sm:pt-20 xl:col-start-1 xl:row-start-1 xl:block xl:w-full xl:max-w-sm xl:justify-self-end">
            <ExistingAccounts picked={form.email} onPick={fillDemo} />
          </aside>
          <aside className="hidden pb-16 pt-14 sm:pt-20 xl:col-start-3 xl:row-start-1 xl:block xl:w-full xl:max-w-sm xl:justify-self-start">
            <SignupCandidates />
          </aside>
        </>
      )}
      </div>
    </div>
  )
}
