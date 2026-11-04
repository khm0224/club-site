import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Empty, FOCUS, Loading, Sheet, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, shortAddr, won } from '../../utils/format'

/*
 * 화주 대시보드: 출근해서 제일 먼저 "지금 손볼 운송이 있나?"를 본다.
 * → 상태별 건수를 한 줄 판으로, 0건이어도 숨기지 않고(누르면 그 상태 목록), 그 아래 최근 요청 표.
 */
export default function DashboardPage() {
  const user = useSelector((s) => s.user)
  const [summary, setSummary] = useState(null)
  const [recent, setRecent] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    // 현황 카드 + 최근 요청 5건
    const load = async () => {
      try {
        const summaryRes = await getSummary()
        const recentRes = await getMyRequests({ page: 1, size: 5 })
        setSummary(summaryRes.data)
        setRecent(recentRes.data.content)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    load()
  }, [])

  const cells = summary && [
    { label: '배차 대기', value: summary.requested, to: '/company/requests?status=REQUESTED', dot: 'bg-amber-500', hint: '기사님 수락을 기다려요' },
    { label: '배차 완료', value: summary.assigned, to: '/company/requests?status=ASSIGNED', dot: 'bg-indigo-600', hint: '출발 전이에요' },
    { label: '운송 중', value: summary.inTransit, to: '/company/requests?status=IN_TRANSIT', dot: 'bg-sky-600', hint: '이동하고 있어요' },
    { label: '이번 달 완료', value: summary.completedThisMonth, to: '/company/requests?status=COMPLETED', dot: 'bg-emerald-600', hint: '하차까지 끝났어요' },
  ]

  return (
    <>
      <AppTitle title={`${user?.name ?? ''}님의 운송 현황`} desc="상태를 누르면 해당 요청만 모아 볼 수 있어요." />
      <Alert>{error}</Alert>

      {!summary && !error ? <Loading /> : summary && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
          {/* 상태별 건수: 한 판 안에 칸으로 */}
          <Sheet bodyClassName="grid grid-cols-2 divide-slate-100 md:grid-cols-4 md:divide-x [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-slate-100 md:[&>*:nth-child(-n+2)]:border-b-0">
            {cells.map((c) => (
              <Link key={c.label} to={c.to} className={`group block px-5 py-5 transition-colors hover:bg-slate-50 motion-reduce:transition-none ${FOCUS}`}>
                <p className="flex items-center gap-2 text-[14px] font-semibold text-slate-700">
                  <span className={`h-2 w-2 rounded-full ${c.dot}`} aria-hidden="true" />
                  {c.label}
                </p>
                <p className="mt-2 text-[32px] font-bold leading-none tabular-nums text-slate-900">
                  {num(c.value)}<span className="ml-1 text-[16px] font-semibold text-slate-600">건</span>
                </p>
                <p className="mt-2 text-[13px] text-slate-600 group-hover:text-slate-900">{c.hint} →</p>
              </Link>
            ))}
          </Sheet>

          {/* 이번 달 운송비 (정산 담당자가 자주 묻는 숫자) */}
          <Sheet bodyClassName="flex h-full flex-col justify-between px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">이번 달 운송비</p>
            <div>
              <p className="mt-2 text-[28px] font-bold leading-none tabular-nums text-slate-900">{won(summary.feeThisMonth)}</p>
              <p className="mt-2 text-[13px] text-slate-600">하차 완료된 운송 기준</p>
            </div>
          </Sheet>
        </div>
      )}

      <Sheet
        className="mt-6"
        title="최근 요청"
        right={<Link to="/company/requests" className={`rounded text-[14px] font-semibold text-slate-700 hover:text-slate-900 ${FOCUS}`}>전체 보기 →</Link>}
      >
        {recent && recent.length === 0 && (
          <div className="p-5">
            <Empty title="아직 등록한 요청이 없어요" desc="첫 운송 요청을 등록해 보세요."
              action={<Link to="/company/requests/new" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>운송 요청하기</Link>} />
          </div>
        )}
        {recent && recent.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {recent.map((r) => (
              <li key={r.shipmentId}>
                <Link
                  to={`/company/requests/${r.shipmentId}`}
                  className={`grid gap-2 px-5 py-4 transition-colors hover:bg-slate-50 motion-reduce:transition-none lg:grid-cols-[7.5rem_minmax(0,1fr)_8rem_7rem_7rem] lg:items-center lg:gap-6 ${FOCUS}`}
                >
                  <div className="flex items-center justify-between gap-3 lg:block">
                    <ShipmentBadge status={r.status} />
                    <p className="text-[13px] tabular-nums text-slate-600 lg:mt-1">#{r.shipmentId}</p>
                  </div>
                  <p className="min-w-0 truncate text-[15px] text-slate-900">
                    {shortAddr(r.pickupAddress)} <span className="text-slate-500" aria-label="에서">→</span> {shortAddr(r.deliveryAddress)}
                  </p>
                  <p className="text-[14px] tabular-nums text-slate-600">상차 {dateTime(r.pickupAt)}</p>
                  <p className="text-[14px] text-slate-700">{r.driverName ?? <span className="text-slate-500">기사 대기</span>}</p>
                  <p className="text-[16px] font-bold tabular-nums text-slate-900 lg:text-right">{won(r.estimatedFee)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!recent && !error && <div className="p-5"><Loading /></div>}
      </Sheet>
    </>
  )
}
