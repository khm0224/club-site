import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { homeOf } from '../utils/routes'
import { BTN } from './main/shared'
import { AUTH_H1, AUTH_LEAD } from '../components/auth/publicLook'

/*
 * 없는 주소 (공개 화면 모양, 메인과 같은 글자 · 버튼)
 * [처음으로] + 로그인한 채면 [내 화면으로] (역할은 앱이 뜰 때 이미 받은 store 값 — 새로 묻지 않음. 관리자 포함 homeOf)
 * 키보드 순서: 처음으로 → 내 화면으로 (예전 하나뿐이던 [처음으로]가 그대로 처음)
 */
export default function NotFoundPage() {
  const user = useSelector((s) => s.user)
  const ready = useSelector((s) => s.authReady)
  return (
    <div className="grid min-h-screen place-items-center bg-white px-4 py-16">
      <main className="w-full max-w-md text-center">
        <p className="text-lg font-semibold text-indigo-700">404</p>
        <h1 className={`mt-3 ${AUTH_H1}`}>페이지를 찾을 수 없어요</h1>
        <p className={AUTH_LEAD}>주소가 바뀌었거나 없는 페이지예요.</p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/" className={`${BTN} h-14 bg-indigo-700 px-8 text-lg text-white hover:bg-indigo-800 active:bg-indigo-900`}>처음으로</Link>
          {ready && user && <Link to={homeOf(user.userType)} className={`${BTN} h-14 border border-slate-300 bg-white px-8 text-lg text-slate-900 hover:bg-slate-50 active:bg-slate-100`}>내 화면으로</Link>}
        </div>
      </main>
    </div>
  )
}
