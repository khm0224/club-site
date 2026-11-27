import { useCallback, useEffect, useRef, useState } from 'react'
import { getCurrentAssignments, getMyApplications, getMyAssignments, getOpenRequests, getPendingAssignments } from '../../api/assignmentApi'
import { getMyOffers } from '../../api/offerApi'

/*
 * 기사 메뉴 건수 (화주 사이드바 건수와 같은 역할). 기사용 요약 API 가 없어서 목록 API 를 size=1 로 불러 totalElements 만 씀
 * 화면을 옮길 때마다 + 1분마다(탭이 보일 때만) 다시 셈. 하나가 실패해도 나머지는 보여 줌 (실패한 칸은 null = 숫자 없음)
 * 반환: { open, applications(검토 중), offers, ongoing(운행 중 + 수락 대기), ACTIVE, COMPLETED, CANCELLED }
 */
const total = (p) => p.then((r) => Number(r.data?.totalElements ?? 0))
const len = (p) => p.then((r) => (Array.isArray(r.data) ? r.data.length : 0))

export function useDriverCounts(pathname) {
  const [counts, setCounts] = useState(null)
  const seq = useRef(0)
  const refresh = useCallback(() => {
    const mine = ++seq.current
    const jobs = {
      open: total(getOpenRequests({ page: 1, size: 1 })),
      pendingApps: total(getMyApplications({ status: 'PENDING', page: 1, size: 1 })),
      offers: len(getMyOffers()),
      current: len(getCurrentAssignments()),
      waiting: len(getPendingAssignments()),
      ACTIVE: total(getMyAssignments({ filter: 'ACTIVE', page: 1, size: 1 })),
      COMPLETED: total(getMyAssignments({ filter: 'COMPLETED', page: 1, size: 1 })),
      CANCELLED: total(getMyAssignments({ filter: 'CANCELLED', page: 1, size: 1 })),
    }
    const keys = Object.keys(jobs)
    Promise.allSettled(Object.values(jobs)).then((res) => {
      if (mine !== seq.current) return
      const v = Object.fromEntries(keys.map((k, i) => [k, res[i].status === 'fulfilled' ? res[i].value : null]))
      const sum = (a, b) => (a == null && b == null ? null : (a ?? 0) + (b ?? 0))
      setCounts({
        open: v.open,
        applications: v.pendingApps, // 선정(SELECTED)은 운송이 끝나도 그대로라 세지 않음. 수락 대기는 진행 중 건수에
        offers: v.offers,
        ongoing: sum(v.current, v.waiting),
        ACTIVE: v.ACTIVE,
        COMPLETED: v.COMPLETED,
        CANCELLED: v.CANCELLED,
      })
    })
  }, [])
  useEffect(() => { refresh() }, [pathname, refresh])
  useEffect(() => {
    const tick = () => { if (!document.hidden) refresh() }
    const id = setInterval(tick, 60000)
    return () => clearInterval(id)
  }, [refresh])
  return counts
}

/*
 * 휴대폰 아래 탭의 빨간 점: 그 탭 건수가 마지막으로 그 탭을 봤을 때보다 늘었으면 점 (숫자는 안 보여 줌)
 * 탭에 들어와 있는 동안은 지금 건수를 "본 것"으로 기억 (localStorage, 못 쓰면 이번 방문 동안만)
 */
const SEEN_KEY = 'hwamul.driverSeen'
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) ?? {} } catch { return {} } }
const writeSeen = (v) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(v)) } catch { /* 저장 못 하면 이번 방문 동안만 */ } }

export function useTabDots(tabCounts, activeTab) {
  const key = JSON.stringify(tabCounts)
  // 기억해 둔 값은 그릴 때마다 읽고(가벼움), 고치는 건 effect 에서 localStorage 에만
  useEffect(() => {
    const now = JSON.parse(key)
    const seen = readSeen()
    let changed = false
    for (const [tab, n] of Object.entries(now)) {
      if (n == null) continue
      // 처음 보는 탭은 지금 건수를 기준으로 (점 없이 시작). 지금 보고 있는 탭 · 줄어든 탭은 지금 건수로
      if ((seen[tab] == null || tab === activeTab || n < seen[tab]) && seen[tab] !== n) { seen[tab] = n; changed = true }
    }
    if (changed) writeSeen(seen)
  }, [key, activeTab])
  const seen = readSeen()
  return Object.fromEntries(Object.entries(tabCounts).map(([tab, n]) => [tab, n != null && seen[tab] != null && n > seen[tab] && tab !== activeTab]))
}
