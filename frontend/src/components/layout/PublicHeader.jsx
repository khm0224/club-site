import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Logo, FOCUS } from '../common/ui'
import { homeOf } from './ProtectedRoute'

/**
 * 공개 화면 헤더.
 * links: 같은 페이지 안 이동 메뉴 [{ href: '#fee', label: '요금 안내' }] (메인에서만 넘김, 768px 이상에서 보임)
 */
export default function PublicHeader({ links = [] }) {
  const user = useSelector((s) => s.user)
  const hidden = useHideOnScrollDown()
  return (
    <header
      className={`sticky top-0 z-40 border-b border-slate-200 bg-white transition-transform duration-300 ease-out focus-within:translate-y-0 motion-reduce:transition-none ${hidden ? '-translate-y-full' : 'translate-y-0'}`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-10">
          <Link to="/" className={`rounded-md ${FOCUS}`}><Logo /></Link>
          {links.length > 0 && (
            <nav aria-label="페이지 안내" className="hidden items-center gap-1 md:flex">
              {links.map((l) => (
                <a key={l.href} href={l.href} className={`rounded-lg px-3 py-2 text-[15px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`}>
                  {l.label}
                </a>
              ))}
            </nav>
          )}
        </div>
        <nav aria-label="계정" className="flex items-center gap-1 text-[15px] font-semibold sm:gap-2">
          {user ? (
            <Link to={homeOf(user.userType)} className={`inline-flex h-10 items-center rounded-lg bg-indigo-700 px-4 text-white hover:bg-indigo-800 ${FOCUS}`}>내 화면으로</Link>
          ) : (
            <>
              <Link to="/login" className={`inline-flex h-10 items-center rounded-lg px-3 text-slate-700 hover:bg-slate-100 ${FOCUS}`}>로그인</Link>
              <Link to="/signup" className={`inline-flex h-10 items-center rounded-lg bg-indigo-700 px-4 text-white hover:bg-indigo-800 ${FOCUS}`}>회원가입</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

/** 아래로 스크롤하면 true(헤더 숨김), 위로 올리거나 맨 위면 false */
function useHideOnScrollDown() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const y = window.scrollY
        if (y < 80) setHidden(false)
        else if (y > last + 6) setHidden(true)
        else if (y < last - 6) setHidden(false)
        last = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  return hidden
}
