import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Logo, FOCUS } from '../common/ui'
import { homeOf } from './ProtectedRoute'

export default function PublicHeader() {
  const user = useSelector((s) => s.user)
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className={`rounded-md ${FOCUS}`}><Logo /></Link>
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
          {user ? (
            <Link to={homeOf(user.userType)} className={`rounded-lg bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800 ${FOCUS}`}>내 화면으로</Link>
          ) : (
            <>
              <Link to="/login" className={`rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 ${FOCUS}`}>로그인</Link>
              <Link to="/signup" className={`rounded-lg bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800 ${FOCUS}`}>회원가입</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
