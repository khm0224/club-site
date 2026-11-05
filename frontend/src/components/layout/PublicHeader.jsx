import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Logo, FOCUS } from '../common/ui'
import { homeOf } from '../../utils/routes'

/**
 * 공개 화면 헤더.
 * links: 같은 페이지 안 이동 메뉴 [{ href: '#fee', label: '요금 안내' }] (메인에서만 넘김, 768px 이상에서 보임)
 * - 맨 위에서는 히어로 윗부분과 같은 색(indigo-50)으로 이어지고, 스크롤하면 흰 바탕 + 아래 선이 생긴다 (반투명·블러는 쓰지 않음)
 * - 메뉴는 버튼 모양 없이 글자만. 지금 보고 있는 섹션은 진하게, 나머지는 흐리게 (토스식)
 */
export default function PublicHeader({ links = [] }) {
  const user = useSelector((s) => s.user)
  const hidden = useHideOnScrollDown()
  const scrolled = useScrolled()
  const active = useActiveSection(links)
  return (
    <header
      className={`sticky top-0 z-40 transition-[transform,background-color,box-shadow] duration-300 ease-out focus-within:translate-y-0 motion-reduce:transition-none ${
        hidden ? '-translate-y-full' : 'translate-y-0'
      } ${scrolled ? 'bg-white shadow-[0_1px_0_rgba(15,23,42,0.08)]' : links.length ? 'bg-indigo-50' : 'bg-white shadow-[0_1px_0_rgba(15,23,42,0.08)]'}`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-12">
          <Link to="/" className={`rounded-md ${FOCUS}`}><Logo /></Link>
          {links.length > 0 && (
            <nav aria-label="페이지 안내" className="hidden items-center gap-7 md:flex">
              {links.map((l) => {
                const on = active === l.href
                return (
                  <a
                    key={l.href}
                    href={l.href}
                    aria-current={on ? 'location' : undefined}
                    className={`rounded py-2 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
                  >
                    {l.label}
                  </a>
                )
              })}
            </nav>
          )}
        </div>
        <nav aria-label="계정" className="flex items-center gap-2 text-[15px] font-semibold sm:gap-5">
          {user ? (
            <Link to={homeOf(user.userType)} className={`inline-flex h-9 items-center rounded-lg bg-slate-900 px-4 text-[14px] text-white transition-colors hover:bg-slate-700 motion-reduce:transition-none ${FOCUS}`}>내 화면으로</Link>
          ) : (
            <>
              <Link to="/signup?role=DRIVER" className={`hidden rounded py-2 text-slate-500 transition-colors hover:text-slate-900 motion-reduce:transition-none lg:inline ${FOCUS}`}>기사님 가입</Link>
              <Link to="/login" className={`rounded px-2 py-2 text-slate-700 transition-colors hover:text-slate-900 motion-reduce:transition-none sm:px-0 ${FOCUS}`}>로그인</Link>
              <Link to="/signup" className={`inline-flex h-9 items-center rounded-lg bg-slate-900 px-4 text-[14px] text-white transition-colors hover:bg-slate-700 motion-reduce:transition-none ${FOCUS}`}>시작하기</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

/** 맨 위에서 조금이라도 내려왔는지 */
function useScrolled() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const f = () => setOn(window.scrollY > 8)
    f()
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return on
}

/** 지금 화면 가운데에 있는 섹션의 href ('#fee' 등). 해당 없으면 null */
function useActiveSection(links) {
  const [active, setActive] = useState(null)
  const key = links.map((l) => l.href).join(',')
  useEffect(() => {
    if (!key) return
    const els = key.split(',').map((h) => document.getElementById(h.slice(1))).filter(Boolean)
    const visible = new Set()
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id)))
        const hit = els.find((el) => visible.has(el.id))
        setActive(hit ? `#${hit.id}` : null)
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [key])
  return active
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
