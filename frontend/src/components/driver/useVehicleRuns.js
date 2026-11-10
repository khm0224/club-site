import { useEffect, useState } from 'react'
import { getCurrentAssignments, getMyAssignments } from '../../api/assignmentApi'
import { toMs } from '../../utils/format'

/*
 * 차량별 운행 기록 (내 차량 목록 오른쪽 칸) — 배차 응답에 차 번호(plateNumber)가 같이 와서 번호로 묶음
 *   month : 이번 달(하차 완료 시각 기준) 완료 건수 · 운송비 합계
 *   last  : 가장 최근 완료 운행 (시각 · 출발 · 도착)
 *   now   : 지금 이 차로 진행 중인 운송 (있으면)
 * 데이터: getCurrentAssignments() + getMyAssignments({ filter: 'COMPLETED', page, size: 10 }) — 최신순이라 최대 5쪽(50건)까지만 봄
 *   1쪽을 먼저 받아 totalPages 를 알고, 2쪽부터는 한꺼번에 요청
 * enabled: false 면 부르지 않음 (기사 정보 탭). 처음 true 가 될 때 한 번만 불러옴
 * 반환: null = 불러오는 중(또는 아직 안 부름) · { byPlate, capped, m } · 실패하면 { failed: true }
 */
const MAX_PAGES = 5

export function useVehicleRuns(enabled = true) {
  const [runs, setRuns] = useState(null)
  const [started, setStarted] = useState(enabled)
  // 처음 켜질 때 한 번: 렌더 중 상태 맞추기 (효과 안 setState 대신)
  if (enabled && !started) setStarted(true)

  useEffect(() => {
    if (!started) return
    let alive = true
    const load = async () => {
      const now = new Date()
      const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      const byPlate = {}
      const of = (p) => (byPlate[p] ??= { month: { n: 0, fee: 0 }, last: null, now: null })
      const cur = await getCurrentAssignments()
      for (const d of Array.isArray(cur.data) ? cur.data : []) if (d.plateNumber && !of(d.plateNumber).now) of(d.plateNumber).now = d
      const first = await getMyAssignments({ filter: 'COMPLETED', page: 1, size: 10 })
      const total = first.data?.totalPages ?? 1
      const last = Math.min(total, MAX_PAGES)
      const rest = await Promise.all(Array.from({ length: Math.max(0, last - 1) }, (_, i) => getMyAssignments({ filter: 'COMPLETED', page: i + 2, size: 10 })))
      for (const res of [first, ...rest]) {
        for (const d of res.data?.content ?? []) {
          if (!d.plateNumber) continue
          const v = of(d.plateNumber)
          const t = toMs(d.deliveredAt)
          if (t != null && t >= from) { v.month.n++; v.month.fee += d.estimatedFare ?? 0 }
          if (t != null && (!v.last || t > toMs(v.last.deliveredAt))) v.last = d
        }
      }
      if (alive) setRuns({ byPlate, capped: total > MAX_PAGES, m: now.getMonth() + 1 })
    }
    load().catch(() => alive && setRuns({ failed: true }))
    return () => { alive = false }
  }, [started])
  return runs
}
