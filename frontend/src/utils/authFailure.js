const KEY = 'lastAuthFailure'
const REASONS = {
  TOKEN_EXPIRED: '로그인 토큰의 유효시간이 끝났어요.',
  INVALID_TOKEN: '서버가 로그인 토큰을 검증하지 못했어요.',
  TOKEN_VERSION_CHANGED: '다른 곳에서 로그인했거나, 로그아웃 · 계정 보안 변경으로 기존 로그인이 풀렸어요.',
  ACCOUNT_UNAVAILABLE: '서버에서 계정을 사용할 수 없는 상태로 판단했어요.',
  AUTH_REQUIRED: '서버에 유효한 로그인 정보가 전달되지 않았어요.',
}
export const authFailureMessage = (reason) => REASONS[reason] || '서버가 로그인 인증을 거절했어요.'

// Only fixed reason codes and API paths survive navigation. No headers, cookies, payload or query string.
export function saveAuthFailure(error, storage) {
  try {
    storage ??= window.sessionStorage
    const path = new URL(error.config?.url || '', 'http://local').pathname
    const reason = Object.hasOwn(REASONS, error.response?.data?.authReason) ? error.response.data.authReason : 'UNKNOWN'
    const failure = { path: path.startsWith('/api/') ? path.slice(0, 250) : '/api',
      method: String(error.config?.method || 'get').toUpperCase().slice(0, 10), reason,
      at: new Date().toISOString() }
    storage.setItem(KEY, JSON.stringify(failure))
    return failure
  } catch { return null }
}
export function readAuthFailure(storage) {
  try {
    storage ??= window.sessionStorage
    const value = JSON.parse(storage.getItem(KEY))
    if (!value || typeof value.path !== 'string' || !value.path.startsWith('/api')
      || typeof value.method !== 'string' || !Number.isFinite(Date.parse(value.at))) return null
    if (Date.now() - Date.parse(value.at) > 15 * 60 * 1000) return null
    return value
  } catch { return null }
}
export function clearAuthFailure(storage) {
  try { (storage ?? window.sessionStorage).removeItem(KEY) } catch { /* Storage can be unavailable. Authentication must still work. */ }
}
