import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Logo, FOCUS } from '../common/ui'
import { homeOf } from '../../utils/routes'

/**
 * 공개 화면 헤더.
 * links: 같은 페이지 안 이동 메뉴 [{ href: '#fee', label: '요금 안내' }] (메인에서만 넘김, 768px 이상에서 보임)
 * - 맨 위에서는 히어로 윗부분과 같은 색(indigo-50)으로 이어지고, 스크롤하면 흰 바탕 + 아래 선이 생긴다 (반투명·블러는 쓰지 않음)
 * - 메뉴는 버튼 모양 없이 글자만. 지금 보고 있는 섹션은 진하게, 나머지는 slate-600 (indigo-50 위 4.5:1 이상)
 * - 누르는 곳은 모두 44px 이상 (로고 · 섹션 링크 · 메뉴 · 로그인 · 시작하기 · 내 화면으로)
 */
export default function PublicHeader({ links = [] }) {
  const user = useSelector((s) => s.user)
  const ready = useSelector((s) => s.authReady)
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
          <Link to="/" className={`inline-flex min-h-11 items-center rounded-md ${FOCUS}`}><Logo /></Link>
          {links.length > 0 && (
            <nav aria-label="페이지 안내" className="hidden items-center gap-7 md:flex">
              {links.map((l) => {
                const on = active === l.href
                return (
                  <a
                    key={l.href}
                    href={l.href}
                    aria-current={on ? 'location' : undefined}
                    className={`inline-flex h-11 min-w-11 items-center justify-center rounded text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {l.label}
                  </a>
                )
              })}
            </nav>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-5">
        {/* 모바일(md 미만): 섹션 메뉴는 버튼으로 펼침 (로그인 후 레이아웃의 메뉴 버튼과 같은 자리) */}
        {links.length > 0 && <MobileSectionMenu links={links} active={active} />}
        <nav aria-label="계정" className="flex items-center gap-2 text-[15px] font-semibold sm:gap-5">
          {/* 로그인 여부를 서버에서 받기 전에는 비워 둠 (로그인 · 시작하기가 잠깐 보였다 바뀌지 않게) */}
          {!ready ? null : user ? (
            <Link to={homeOf(user.userType)} className={`inline-flex h-11 items-center rounded-xl bg-slate-900 px-4 text-[15px] text-white transition-colors hover:bg-slate-700 motion-reduce:transition-none ${FOCUS}`}>내 화면으로</Link>
          ) : (
            <>
              <Link to="/login" className={`inline-flex h-11 min-w-11 items-center justify-center rounded px-2 text-slate-700 transition-colors hover:text-slate-900 motion-reduce:transition-none sm:px-1 ${FOCUS}`}>로그인</Link>
              <Link to="/signup" className={`inline-flex h-11 items-center rounded-xl bg-slate-900 px-4 text-[15px] text-white transition-colors hover:bg-slate-700 motion-reduce:transition-none ${FOCUS}`}>시작하기</Link>
            </>
          )}
        </nav>
        </div>
      </div>
    </header>
  )
}

/** 모바일 섹션 메뉴: 버튼 → 아래로 펼침. 글자를 고르거나 Esc · 바깥을 누르면 닫힘 */
function MobileSectionMenu({ links, active }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open])
  return (
    <div ref={box} className="md:hidden">
      <button type="button" aria-expanded={open} aria-controls="public-section-menu" onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[15px] text-slate-700 hover:bg-slate-100 ${FOCUS}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
        메뉴
      </button>
      {open && (
        <nav id="public-section-menu" aria-label="페이지 안내" className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white px-4 py-2 shadow-lg">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={active === l.href ? 'location' : undefined}
              className={`block rounded-md px-2 py-3 text-[16px] font-semibold ${FOCUS} ${active === l.href ? 'text-slate-900' : 'text-slate-600'}`}>{l.label}</a>
          ))}
        </nav>
      )}
    </div>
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
