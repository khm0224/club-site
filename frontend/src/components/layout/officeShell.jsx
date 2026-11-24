import { useEffect, useRef } from 'react'
import { FOCUS } from '../common/ui'

/*
 * 사무용 화면 틀 공통 부품 (화주 CompanyLayout 에서 옮김 · 모양 그대로) — 화주 · 관리자 틀이 같이 씀
 * - 사이드바 · 서랍 메뉴 한 줄 (ITEM · ITEM_ON · ITEM_OFF), 40px 그림 단추 (ICON_BTN), 로그아웃 그림 (LOGOUT_ICON)
 * - MenuDrawer: 휴대폰 · 태블릿 메뉴 서랍. menuId = 서랍 id (메뉴 단추 aria-controls 와 같게, 기본 company-menu)
 */
const EASE = 'transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none'
export const ITEM = `relative flex h-10 items-center gap-2.5 rounded-lg pl-3 pr-2.5 text-[15px] ${EASE} ${FOCUS}`
// 지금 메뉴 (사이드바 · 서랍 같이): 옅은 회색 바탕 + 굵게(700) + 진한 글자 · 아이콘(gray-900). 옆 색 막대는 두지 않음
export const ITEM_ON = 'bg-gray-100 font-bold text-gray-900'
export const ITEM_OFF = 'font-semibold text-gray-600 hover:bg-gray-50 hover:text-gray-900'
export const ICON_BTN = `grid h-10 w-10 place-items-center rounded-lg ${EASE} ${FOCUS}`
export const LOGOUT_ICON = 'M15 17l5-5-5-5M20 12H9M12 21H5a1 1 0 01-1-1V4a1 1 0 011-1h7'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * 휴대폰 · 태블릿 메뉴 서랍 (role=dialog, aria-modal)
 * 열리면 첫 메뉴로 포커스 · Tab 은 서랍 안에서만 돎 · Esc · 바탕 · 닫기 · 메뉴(링크) 누르면 닫힘 → 메뉴 단추로 포커스 · 뒤 화면 스크롤 막음
 */
export function MenuDrawer({ onClose, returnRef, menuId = 'company-menu', children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const back = returnRef.current
    el.querySelector('nav a')?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const inside = el.contains(document.activeElement)
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      back?.focus()
    }
  }, [onClose, returnRef])

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="co-drawer-bg-in absolute inset-0 bg-gray-900/40" onClick={onClose} aria-hidden="true" />
      <div ref={ref} id={menuId} role="dialog" aria-modal="true" aria-label="메뉴" className="co-drawer-in absolute inset-y-0 left-0 flex w-[300px] max-w-[85%] flex-col overflow-y-auto bg-white px-4 pb-5 pt-3 shadow-[8px_0_24px_rgba(16,24,40,0.12)]">
        {children}
      </div>
    </div>
  )
}
