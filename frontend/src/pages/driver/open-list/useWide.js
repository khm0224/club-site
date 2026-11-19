import { useSyncExternalStore } from 'react'

// PC 나눠 보기(목록 + 미리보기) 기준: 1280px 이상 (시안 "정할 것": 1024~1279 는 목록 칸이 너무 좁아 휴대폰처럼 줄 → 상세)
const QUERY = '(min-width: 1280px)'

const subscribe = (onChange) => {
  const mq = window.matchMedia?.(QUERY)
  if (!mq) return () => {}
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
// 첫 그리기부터 바로 읽음 → 좁은 화면 모양이 잠깐 보였다가 바뀌는 깜빡임 없음
const read = () => !!window.matchMedia?.(QUERY).matches

/** 지금 화면이 xl(1280px) 이상인지. 줄을 버튼(미리보기 선택)으로 그릴지, 링크(상세로)로 그릴지 고를 때 씀 */
export function useWide() {
  return useSyncExternalStore(subscribe, read, () => false)
}
