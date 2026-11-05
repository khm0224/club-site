import { useSyncExternalStore } from 'react'

// 사용자의 "동작 줄이기" 설정 (prefers-reduced-motion). 설정이 바뀌면 바로 다시 그림
const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
const subscribe = (cb) => {
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => mq?.matches ?? false, () => false)
}
