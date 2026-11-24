import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Logo, FOCUS } from '../common/ui'
import { homeOf } from '../../utils/routes'

/**
 * 공개 화면 헤더.
 * links: 같은 페이지 안 이동 메뉴 [{ href: '#fee', label: '요금 안내' }] (메인에서만 넘김, 768px 이상에서 보임)
 * - 메인 맨 위: 히어로 윗부분과 같은 색(indigo-50)으로 이어지는 평평한 줄.
 *   스크롤하면 위아래 8px 띄운 흰 "떠 있는 판"(16px 모서리 · 1px 테 · 옅은 그림자)으로 바뀜. 판 밖은 그 섹션 바탕이 보임 (반투명 · 블러 없음)
 * - 다른 공개 화면(로그인 · 비밀번호 찾기): 흰 줄 + 아래 1px 선
 * - 메뉴는 글자만, 지금 보는 섹션은 진하게 + 아래 잉크색 2px 막대가 섹션을 따라 미끄러짐
 * - 아래로 스크롤하면 숨고 위로 올리면 나타남: 20px 넘게 한쪽으로 굴렸을 때만 바뀌어 잔떨림 없음, 0.5초 감속 곡선(transform 만). 키보드 포커스가 들어오면 항상 보임
 * - 누르는 곳은 모두 44px 이상 (로고 · 섹션 링크 · 메뉴 · 로그인 · 시작하기 · 내 화면으로)
 * 로고가 페이지마다 같은 자리에 오도록 스크롤바 자리는 index.css 의 scrollbar-gutter 로 늘 비워 둠
 */
export default function PublicHeader({ links = [] }) {
  const user = useSelector((s) => s.user)
  const ready = useSelector((s) => s.authReady)
  const hidden = useHideOnScrollDown()
  const scrolled = useScrolled()
  const active = useActiveSection(links)
  const main = links.length > 0
  const floating = main && scrolled
  return (
    <header
      className={`sticky top-0 z-40 h-16 transition-[transform,background-color,box-shadow] duration-500 ease-[cubic-bezier(.22,1,.36,1)] focus-within:translate-y-0 motion-reduce:transition-none ${
        hidden ? '-translate-y-[calc(100%+8px)]' : 'translate-y-0'
      } ${main ? (scrolled ? 'bg-transparent' : 'bg-indigo-50') : 'bg-white shadow-[0_1px_0_rgba(15,23,42,0.08)]'}`}
    >
      <div className="mx-auto h-full max-w-7xl px-2 py-2 sm:px-4 lg:px-6">
        <div
          className={`flex h-full items-center justify-between gap-6 rounded-2xl px-2 ring-1 transition-[background-color,box-shadow] duration-300 ease-out motion-reduce:transition-none ${
            floating ? 'bg-white shadow-[0_1px_0_rgba(15,23,42,0.04),0_12px_32px_-14px_rgba(15,23,42,0.28)] ring-slate-200/90' : 'bg-transparent ring-transparent'
          }`}
        >
          <div className="flex items-center gap-10">
            <Link to="/" className={`inline-flex min-h-11 items-center rounded-md ${FOCUS}`}><Logo /></Link>
            {main && <SectionNav links={links} active={active} />}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* 모바일(md 미만): 섹션 메뉴는 버튼으로 펼침 */}
            {main && <MobileSectionMenu links={links} active={active} />}
            <nav aria-label="계정" className="flex items-center gap-1 text-[15px] font-semibold sm:gap-2">
              {/* 로그인 여부를 서버에서 받기 전에는 비워 둠 (로그인 · 시작하기가 잠깐 보였다 바뀌지 않게) */}
              {!ready ? null : user ? (
                <Link to={homeOf(user.userType)} className={`${DARK_BTN} ${FOCUS}`}>내 화면으로<Arrow /></Link>
              ) : (
                <>
                  <Link to="/login" className={`inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-3 text-slate-700 transition-colors hover:bg-slate-900/5 hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`}>로그인</Link>
                  <Link to="/signup" className={`${DARK_BTN} ${FOCUS}`}>시작하기<Arrow /></Link>
                </>
              )}
            </nav>
          </div>
        </div>
      </div>
    </header>
  )
}

const DARK_BTN = 'group/cta inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-900 pl-4 pr-3.5 text-[15px] text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none'
/** 단추 끝 작은 화살표: 마우스를 올리면 2px 앞으로 */
function Arrow() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 motion-reduce:transition-none">
      <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
    </svg>
  )
}

/** 섹션 이동 메뉴 (768px 이상): 지금 섹션은 진하게 + 아래 2px 잉크색 막대가 미끄러져 따라감 (transform 만) */
function SectionNav({ links, active }) {
  const navRef = useRef(null)
  const [bar, setBar] = useState(null) // { x, w }
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return undefined
    const place = () => {
      const a = active && nav.querySelector(`a[href="${active}"]`)
      setBar(a ? { x: a.offsetLeft, w: a.offsetWidth } : null)
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [active])
  return (
    <nav ref={navRef} aria-label="페이지 안내" className="relative hidden items-center gap-1 md:flex">
      {links.map((l) => {
        const on = active === l.href
        return (
          <a
            key={l.href}
            href={l.href}
            aria-current={on ? 'location' : undefined}
            className={`inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-3 text-[15px] font-semibold tracking-[-0.01em] transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'text-slate-900' : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'}`}
          >
            {l.label}
          </a>
        )
      })}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0.5 left-0 h-0.5 w-px origin-left rounded-full bg-indigo-700 transition-[transform,opacity] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${bar ? 'opacity-100' : 'opacity-0'}`}
        style={bar ? { transform: `translateX(${bar.x + 12}px) scaleX(${bar.w - 24})` } : undefined}
      />
    </nav>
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
        <nav id="public-section-menu" aria-label="페이지 안내" className="absolute inset-x-2 top-[60px] rounded-2xl bg-white px-2 py-2 shadow-[0_16px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-200 sm:inset-x-4">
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

/** 아래로 스크롤하면 true(헤더 숨김), 위로 올리거나 맨 위면 false.
 * 한쪽으로 20px 넘게 굴렸을 때만 바뀜 (방향이 바뀌면 다시 셈) → 트랙패드 잔떨림 · 스냅 끝의 작은 되돌림에 흔들리지 않음 */
function useHideOnScrollDown() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let run = 0 // 같은 방향으로 굴린 거리 (아래 +, 위 −)
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const y = window.scrollY
        const d = y - last
        last = y
        if (y < 80) { run = 0; setHidden(false); return }
        run = Math.sign(d) === Math.sign(run) ? run + d : d
        if (run > 20) setHidden(true)
        else if (run < -20) setHidden(false)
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
