// 임시 화면 테스트: 새로고침하면 저장된 숨김 기록을 무시하고 다시 표시. false면 기존 30분 숨김 복원.
export const RESET_BANNER_ON_REFRESH = true
export const BANNER_HIDE_MS = 30 * 60 * 1000
export const bannerStorageKey = userId => `driver:urgent-banner:hidden-until:${userId}`

// 브라우저 저장이 차단돼도 현재 앱 안에서는 닫힘 상태를 유지한다.
const memory = new Map()
export function isBannerDismissed(storage, userId, now = Date.now()) {
  if (userId == null) return true
  const key = bannerStorageKey(userId)
  let until = memory.get(key) ?? 0
  try { until = Math.max(until, Number(storage.getItem(key)) || 0) } catch { /* 현재 앱의 기록 사용 */ }
  return Number.isFinite(until) && until > now
}

export function dismissBanner(storage, userId, now = Date.now()) {
  if (userId == null) return
  const key = bannerStorageKey(userId)
  const until = now + BANNER_HIDE_MS
  memory.set(key, until)
  try { storage.setItem(key, String(until)) } catch { /* 현재 앱에서는 숨김 유지 */ }
  return until
}
