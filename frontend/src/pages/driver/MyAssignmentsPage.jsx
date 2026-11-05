import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, DispatchBadge, Empty, LineIcon, Loading, PageHead, Pagination, RouteLines, StatusIcon, Tabs } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { STATUS_COLOR, dateTime, num, toMs, won } from '../../utils/format'

// 탭 아이콘: 진행 중 = 트럭, 완료 = 상자, 취소 = X (색은 고른 탭에만)
const FILTERS = [
  { value: 'ALL', label: '전체' },
  ...[['ACTIVE', '진행 중', 'IN_TRANSIT'], ['COMPLETED', '완료', 'COMPLETED'], ['CANCELED', '취소', 'CANCELED']].map(([value, label, s]) => ({
    value, label, icon: (on) => <StatusIcon status={s} className={`h-4 w-4 ${on ? STATUS_COLOR[s] : 'text-slate-400'}`} />,
  })),
]

// 사이드바 기록 메뉴와 같은 이름
const TITLE = { ALL: '전체 내역', ACTIVE: '진행 중 내역', COMPLETED: '완료 내역', CANCELED: '취소 내역' }

/*
 * 기사: 내 운송 내역
 * 한 줄 = 날짜 · 상태 / 경로(시 · 구 진하게) / 화주 · 번호 / 금액
 * 완료 탭에서는 이번 달(하차 완료 시각 기준) 합계를 위에 크게 + 이 페이지 합계
 * 데이터: getMyAssignments({ filter, page, size: 10 }) 그대로
 *   이번 달 합계도 같은 API(filter=COMPLETED, size=10)를 1쪽부터 넘기며 셈. 최신순이라 지난달 이전 것만 나오면 멈춤, 최대 10쪽
 */
const MONTH_MAX_PAGES = 10
export default function MyAssignmentsPage() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'ALL'
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchList = async () => {
      setData(null)
      try {
        const res = await getMyAssignments({ filter, page, size: 10 })
        setData(res.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    fetchList()
  }, [filter, page])

  // 이번 달 완료 합계 (완료 탭일 때만, 쪽을 넘겨도 다시 세지 않음)
  const [month, setMonth] = useState(null)
  useEffect(() => {
    if (filter !== 'COMPLETED') return
    let alive = true
    const start = new Date()
    start.setDate(1)
    start.setHours(0, 0, 0, 0)
    const from = start.getTime()
    const oldLine = from - 7 * 86400000 // 지난달 말에 수락해서 이번 달에 끝낸 것까지 보려고 1주 여유
    const count = async () => {
      let total = 0
      let n = 0
      let capped = false
      for (let p = 1; ; p++) {
        const res = await getMyAssignments({ filter: 'COMPLETED', page: p, size: 10 })
        const items = res.data?.content ?? []
        for (const d of items) {
          const t = toMs(d.completedAt)
          if (t != null && t >= from) { total += d.estimatedFee ?? 0; n++ }
        }
        const allOld = items.every((d) => (toMs(d.acceptedAt) ?? 0) < oldLine)
        if (allOld || p >= (res.data?.totalPages ?? 1)) break
        if (p >= MONTH_MAX_PAGES) { capped = true; break }
      }
      if (alive) setMonth({ total, n, capped, m: start.getMonth() + 1 })
    }
    count().catch(() => alive && setMonth({ failed: true }))
    return () => { alive = false }
  }, [filter])

  const done = data?.content.filter((d) => d.status === 'COMPLETED') ?? []
  const total = done.reduce((a, d) => a + (d.estimatedFee ?? 0), 0)

  return (
    <>
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.history} />}
        group="기록"
        title={TITLE[filter] ?? '전체 내역'}
        count={data ? num(data.totalElements) : null}
        desc={filter === 'COMPLETED' ? '하차까지 끝낸 운송이에요. 위에 이번 달 운송비 합계가 나와요.' : '지금까지 맡은 운송이에요.'}
      />

      {filter === 'COMPLETED' && data && data.content.length > 0 && (
        <div className="mb-4 grid gap-4 rounded-lg bg-slate-900 px-6 py-5 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div aria-live="polite">
            <p className="text-[14px] font-semibold text-slate-300">{month?.m ?? new Date().getMonth() + 1}월 완료 운송비</p>
            <p className="mt-1 text-[30px] font-bold leading-tight tabular-nums tracking-tight">
              {!month ? <span className="text-[18px] font-semibold text-slate-400">계산 중…</span> : month.failed ? <span className="text-[18px] font-semibold text-slate-400">불러오지 못했어요</span> : won(month.total)}
            </p>
            {month && !month.failed && (
              <p className="mt-1 text-[13px] text-slate-400">{month.n}건 · 하차 완료 시각 기준{month.capped ? ' · 최근 100건까지만 셈' : ''}</p>
            )}
          </div>
          <div className="border-t border-slate-700 pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
            <p className="text-[13px] text-slate-400">이 페이지 {done.length}건</p>
            <p className="mt-0.5 text-[18px] font-bold tabular-nums">{won(total)}</p>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* 상태 탭은 휴대폰 · 태블릿에서만 (PC는 사이드바 기록 메뉴가 같은 역할) */}
        <div className="lg:hidden"><Tabs label="상태" items={FILTERS} value={filter} onChange={(v) => setParams({ filter: v })} inCard /></div>
        <Alert>{error}</Alert>
        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty bare title="내역이 없어요" />}
        {data && data.content.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {data.content.map((d) => {
              const [day, time] = dateTime(d.completedAt ?? d.canceledAt ?? d.acceptedAt).split(' ')
              return (
                <li key={d.dispatchId} className="px-5 py-4 sm:grid sm:grid-cols-[110px_120px_minmax(0,1fr)_140px] sm:items-center sm:gap-5 sm:px-6">
                  {/* 날짜 */}
                  <p className="hidden tabular-nums sm:block">
                    <span className="font-semibold text-slate-900">{day}</span>
                    {time && <span className="ml-1.5 text-slate-500">{time}</span>}
                  </p>
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <DispatchBadge status={d.status} />
                    <p className="text-[13px] tabular-nums text-slate-500 sm:hidden">{day} {time}</p>
                  </div>
                  {/* 경로 + 화주 */}
                  <div className="mt-3 min-w-0 sm:mt-0">
                    <RouteLines from={d.pickupAddress} to={d.deliveryAddress} />
                    <p className="mt-2 pl-5 text-[13px] text-slate-500">{d.companyName ?? '화주'} · 운송번호 {d.shipmentId}</p>
                  </div>
                  <p className={`mt-2 text-right text-[18px] font-bold tabular-nums sm:mt-0 ${d.status === 'CANCELED' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{won(d.estimatedFee)}</p>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ filter, page: p })} />}
    </>
  )
}
