import { useEffect, useRef } from 'react'

/*
 * 관리자 화면(D-18) 포커스 되돌리기
 * 판 · 버튼으로 처리하고 다시 불러온 뒤, 누른 버튼이 사라져(보류 → 보류 버튼 없음 · 확정 → 지급 · 제재 취소 등) 포커스가 body 로 떨어졌으면
 * 그 줄 번호(rowAnchorId) → 그 줄도 없으면(필터에서 빠짐) 화면 제목으로 옮김. 버튼이 그대로면 판이 돌려준 자리 그대로
 */

/** 줄 번호(포커스 받는 곳, tabIndex -1) id */
export const rowAnchorId = (kind, id) => `admin-${kind}-${id}`

/**
 * const markFocus = useFocusAfterReload(data, kind, headingRef)
 * 처리 성공 직후 markFocus(id) → data 가 바뀌어 그려진 뒤 포커스가 body 면 rowAnchorId(kind, id) → 제목
 */
export function useFocusAfterReload(data, kind, headingRef) {
  const pending = useRef(null)
  useEffect(() => {
    const id = pending.current
    if (id == null) return
    pending.current = null
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    ;(document.getElementById(rowAnchorId(kind, id)) ?? headingRef?.current)?.focus()
  }, [data, kind, headingRef])
  return (id) => { pending.current = id }
}
