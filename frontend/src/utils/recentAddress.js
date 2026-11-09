// 자주 쓰는 주소 — 이 브라우저에만 저장 (서버 저장 없음)
// 요청을 등록하면 상차지 · 하차지를 앞에 넣고, 같은 주소는 하나만, 최대 8개
const KEY = 'hwamul.recentAddress'
const MAX = 8

export function loadRecentAddresses() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((a) => typeof a === 'string') : []
  } catch {
    return []
  }
}

export function saveRecentAddresses(...addrs) {
  try {
    const next = [...addrs.map((a) => a?.trim()).filter(Boolean), ...loadRecentAddresses()]
    localStorage.setItem(KEY, JSON.stringify([...new Set(next)].slice(0, MAX)))
  } catch {
    // 저장이 막힌 브라우저(사생활 보호 모드 등)는 그냥 넘어감
  }
}
