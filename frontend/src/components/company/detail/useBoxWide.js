import { useCallback, useState, useSyncExternalStore } from 'react'

/**
 * 판 폭이 min 이상인지 (요청 상세 두 열 ↔ 한 열). 사이드바 · 여백이 폭마다 달라서 화면 폭이 아니라 본문 상자 폭을 잼
 * 한 열일 때는 DOM 순서 자체를 바꿔 그림 (CSS order 로 보이는 순서만 바꾸면 Tab · 낭독 순서와 어긋남)
 * 반환: [ref 콜백, wide]. 상자가 붙기 전에는 넓은 쪽(true) — ref 가 붙는 커밋에서 바로 다시 그려 그리기 전에 맞춰짐
 */
export function useBoxWide(min) {
  const [el, setEl] = useState(null)
  const subscribe = useCallback((onChange) => {
    if (!el) return () => {}
    const ro = new ResizeObserver(onChange)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  const wide = useSyncExternalStore(subscribe, () => (el ? el.clientWidth >= min : true), () => true)
  return [setEl, wide]
}
