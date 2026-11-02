import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useCookies } from 'react-cookie'
import api from '../api/axios'
import { login, logout } from '../store/userSlice'

function TestMain() {
  const dispatch = useDispatch()
  const user = useSelector((state) => state.user)
  const [cookies, setCookie, removeCookie] = useCookies(['testCookie'])
  const [apiResult, setApiResult] = useState('아직 요청 안 함')

  const callApi = async () => {
    setApiResult('요청 중...')
    try {
      const res = await api.get('/')
      setApiResult(`성공 (status ${res.status})`)
    } catch (err) {
      setApiResult(
        err.response
          ? `서버 응답 있음 (status ${err.response.status})`
          : '연결 실패 - 백엔드가 켜져 있는지 확인'
      )
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-indigo-600 text-white">
        <nav className="mx-auto flex max-w-4xl items-center justify-between p-4">
          <h1 className="text-xl font-bold">Club Site (Test)</h1>
          <div className="flex gap-4">
            <Link to="/" className="hover:underline">메인</Link>
            <Link to="/home" className="hover:underline">Home</Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto grid max-w-4xl gap-4 p-4 sm:grid-cols-2">
        <section className="rounded-lg bg-white p-5 shadow">
          <h2 className="mb-2 font-semibold">Redux</h2>
          <p className="mb-3 text-sm text-gray-600">
            로그인 상태: {user.isLoggedIn ? `${user.info.name} 로그인됨` : '로그아웃'}
          </p>
          <button
            onClick={() =>
              user.isLoggedIn ? dispatch(logout()) : dispatch(login({ name: '테스터' }))
            }
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700"
          >
            {user.isLoggedIn ? '로그아웃' : '로그인'}
          </button>
        </section>

        <section className="rounded-lg bg-white p-5 shadow">
          <h2 className="mb-2 font-semibold">Cookie</h2>
          <p className="mb-3 text-sm text-gray-600">
            testCookie: {cookies.testCookie ?? '없음'}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setCookie('testCookie', Date.now(), { path: '/' })}
              className="rounded bg-emerald-600 px-3 py-1.5 text-sm text-white hover:bg-emerald-700"
            >
              쿠키 저장
            </button>
            <button
              onClick={() => removeCookie('testCookie', { path: '/' })}
              className="rounded bg-gray-200 px-3 py-1.5 text-sm hover:bg-gray-300"
            >
              쿠키 삭제
            </button>
          </div>
        </section>

        <section className="rounded-lg bg-white p-5 shadow sm:col-span-2">
          <h2 className="mb-2 font-semibold">Axios (백엔드 연결)</h2>
          <p className="mb-3 text-sm text-gray-600">결과: {apiResult}</p>
          <button
            onClick={callApi}
            className="rounded bg-amber-500 px-3 py-1.5 text-sm text-white hover:bg-amber-600"
          >
            GET {api.defaults.baseURL}/
          </button>
        </section>
      </main>
    </div>
  )
}

export default TestMain
