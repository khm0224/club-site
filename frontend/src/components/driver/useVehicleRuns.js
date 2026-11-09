import { useEffect, useState } from 'react'
import { getCurrentAssignments, getMyAssignments } from '../../api/assignmentApi'
import { toMs } from '../../utils/format'

/*
 * 차량별 운행 기록 (내 차량 목록 오른쪽 칸) — 배차 응답에 차 번호(plateNumber)가 같이 와서 번호로 묶음
 *   month : 이번 달(하차 완료 시각 기준) 완료 건수 · 운송비 합계
 *   last  : 가장 최근 완료 운행 (시각 · 출발 · 도착)
 *   now   : 지금 이 차로 진행 중인 운송 (있으면)
 * 데이터: getCurrentAssignments() + getMyAssignments({ filter: 'COMPLETED', page, size: 10 }) — 최신순이라 최대 5쪽(50건)까지만 봄
 * 반환: null = 불러오는 중 · { byPlate, capped, m } · 실패하면 { failed: true }
 */
const MAX_PAGES = 5

export function useVehicleRuns() {
  const [runs, setRuns] = useState(null)
  useEffect(() => {
    let alive = true
    const load = async () => {
      const now = new Date()
      const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      const byPlate = {}
      const of = (p) => (byPlate[p] ??= { month: { n: 0, fee: 0 }, last: null, now: null })
      const cur = await getCurrentAssignments()
      for (const d of Array.isArray(cur.data) ? cur.data : []) if (d.plateNumber && !of(d.plateNumber).now) of(d.plateNumber).now = d
      let capped = false
      for (let p = 1; ; p++) {
        const res = await getMyAssignments({ filter: 'COMPLETED', page: p, size: 10 })
        const items = res.data?.content ?? []
        for (const d of items) {
          if (!d.plateNumber) continue
          const v = of(d.plateNumber)
          const t = toMs(d.deliveredAt)
          if (t != null && t >= from) { v.month.n++; v.month.fee += d.estimatedFare ?? 0 }
          if (t != null && (!v.last || t > toMs(v.last.deliveredAt))) v.last = d
        }
        if (p >= (res.data?.totalPages ?? 1)) break
        if (p >= MAX_PAGES) { capped = true; break }
      }
      if (alive) setRuns({ byPlate, capped, m: now.getMonth() + 1 })
    }
    load().catch(() => alive && setRuns({ failed: true }))
    return () => { alive = false }
  }, [])
  return runs
}
