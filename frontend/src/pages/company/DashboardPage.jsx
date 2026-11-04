import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Card, Empty, Loading, PageTitle, Route, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, shortAddr, won } from '../../utils/format'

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

  const cards = summary && [
    { label: '배차 대기', value: num(summary.requested, '건'), to: '/company/requests?status=REQUESTED', cls: 'text-amber-600' },
    { label: '배차 완료', value: num(summary.assigned, '건'), to: '/company/requests?status=ASSIGNED', cls: 'text-indigo-700' },
    { label: '운송 중', value: num(summary.inTransit, '건'), to: '/company/requests?status=IN_TRANSIT', cls: 'text-sky-600' },
    { label: '이번 달 완료', value: num(summary.completedThisMonth, '건'), to: '/company/requests?status=COMPLETED', cls: 'text-emerald-600' },
  ]

  return (
    <>
      <PageTitle
        title={`안녕하세요, ${user?.name}님`}
        desc="오늘의 운송 현황입니다."
        right={<Link to="/company/requests/new" className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">+ 운송 요청</Link>}
      />
      <Alert>{error}</Alert>

      {!summary && !error ? <Loading /> : summary && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {cards.map((c) => (
              <Link key={c.label} to={c.to} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition-shadow hover:ring-indigo-300 motion-reduce:transition-none">
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className={`mt-2 text-3xl font-extrabold ${c.cls}`}>{c.value}</p>
              </Link>
            ))}
          </div>
          <Card className="mt-4 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-indigo-700 to-indigo-600 text-white ring-0">
            <p className="text-indigo-100">이번 달 운송비 (완료 기준)</p>
            <p className="text-2xl font-extrabold">{won(summary.feeThisMonth)}</p>
          </Card>
        </>
      )}

      <div className="mt-8 mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">최근 요청</h2>
        <Link to="/company/requests" className="text-sm font-semibold text-indigo-700">전체 보기</Link>
      </div>
      {recent && recent.length === 0 && (
        <Empty title="아직 등록한 요청이 없어요" desc="첫 운송 요청을 등록해 보세요."
          action={<Link to="/company/requests/new" className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">운송 요청하기</Link>} />
      )}
      {recent && recent.length > 0 && (
        <Card className="divide-y divide-slate-100 p-0">
          {recent.map((r) => (
            <Link key={r.shipmentId} to={`/company/requests/${r.shipmentId}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-slate-50 lg:flex-row lg:items-center lg:gap-6">
              <div className="flex items-center gap-3 lg:w-36"><ShipmentBadge status={r.status} /><span className="text-xs text-slate-500">#{r.shipmentId}</span></div>
              <div className="min-w-0 flex-1 overflow-hidden"><Route from={shortAddr(r.pickupAddress)} to={shortAddr(r.deliveryAddress)} compact /></div>
              <div className="text-sm text-slate-500 lg:w-28">{dateTime(r.pickupAt)} 상차</div>
              <div className="text-sm text-slate-600 lg:w-24">{r.driverName ?? '기사 대기'}</div>
              <div className="font-bold lg:w-28 lg:text-right">{won(r.estimatedFee)}</div>
            </Link>
          ))}
        </Card>
      )}
    </>
  )
}
