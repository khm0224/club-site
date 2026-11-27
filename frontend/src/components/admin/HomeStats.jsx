import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminStats } from '../../api/statsApi'
import { CARD } from '../company/office'
import { FOCUS } from '../common/ui'
import { num, won } from '../../utils/format'
import { Legend, LineChart } from './charts/Charts'

/** 운영 현황 가운데: 최근 7일 처리량 한눈에 (숫자 4개 + 선 그래프) → [통계 자세히] */
export default function HomeStats({ refreshKey }) {
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    getAdminStats(7).then((res) => { if (alive) setData(res.data) }).catch(() => { if (alive) setData(false) })
    return () => { alive = false }
  }, [refreshKey])
  if (data === false) return null
  const k = data?.kpi ?? {}
  const n = (v) => Number(v) || 0
  const items = [
    ['오늘 들어온 요청', `${num(k.todayRequested)}건`],
    ['오늘 완료', `${num(k.todayCompleted)}건`],
    ['7일 매칭률', n(k.requested) ? `${Math.round((n(k.matched) / n(k.requested)) * 100)}%` : '-'],
    ['미수금', `${won(n(k.receivable))}`],
  ]
  return (
    <section aria-labelledby="home-stats-h" className={`${CARD} mt-4 px-5 py-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-stats-h" className="text-[16px] font-bold leading-6 text-gray-900">최근 7일</h2>
        <Link to="/admin/stats" className={`rounded px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-900 ${FOCUS}`}>통계 자세히 ›</Link>
      </div>
      {!data ? <p className="py-6 text-[14px] text-gray-600">불러오는 중…</p> : (
        <div className="mt-3 grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <dl className="grid grid-cols-2 gap-3">
            {items.map(([l, v]) => (
              <div key={l} className="rounded-lg bg-gray-50 px-3 py-2.5"><dt className="text-[13px] text-gray-600">{l}</dt><dd className="text-[18px] font-bold tabular-nums text-gray-900">{v}</dd></div>
            ))}
          </dl>
          <div>
            <Legend items={[{ label: '들어온 요청' }, { label: '배차 확정' }, { label: '운송 완료' }]} />
            <LineChart rows={data.daily ?? []} height={150} label="최근 7일 요청 · 배차 · 완료" format={(v) => `${Math.round(v)}`}
              series={[{ key: 'requested', label: '들어온 요청' }, { key: 'assigned', label: '배차 확정' }, { key: 'completed', label: '운송 완료' }]} />
          </div>
        </div>
      )}
    </section>
  )
}
