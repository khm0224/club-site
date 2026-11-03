import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMyRequests } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Card, Empty, Loading, PageTitle, Pagination, Route, ShipmentBadge } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

const TABS = [
  { value: '', label: '전체' }, { value: 'REQUESTED', label: '배차 대기' }, { value: 'ASSIGNED', label: '배차 완료' },
  { value: 'IN_TRANSIT', label: '운송 중' }, { value: 'COMPLETED', label: '완료' }, { value: 'CANCELED', label: '취소' },
]

export default function RequestListPage() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const fetchList = async () => {
      setData(null)
      try {
        const res = await getMyRequests({ status: status || undefined, page, size: 10 })
        setData(res.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    fetchList()
  }, [status, page])

  const go = (next) => setParams(Object.fromEntries(Object.entries({ status, page, ...next }).filter(([, v]) => v !== '' && v !== 1)))

  return (
    <>
      <PageTitle title="요청 목록" desc={data ? `총 ${data.totalElements}건` : undefined}
        right={<Link to="/company/requests/new" className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">+ 운송 요청</Link>} />

      <div className="mb-5 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-slate-200/70">
        {TABS.map((t) => (
          <button key={t.value} onClick={() => go({ status: t.value, page: 1 })}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${status === t.value ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{t.label}</button>
        ))}
      </div>

      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="해당하는 요청이 없어요" />}
      {data && data.content.length > 0 && (
        <>
          {/* 데스크톱 표 */}
          <Card className="hidden overflow-hidden p-0 md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <tr><th className="px-5 py-3">번호</th><th className="px-3 py-3">상태</th><th className="px-3 py-3">경로</th><th className="px-3 py-3">화물 · 차량</th><th className="px-3 py-3">상차</th><th className="px-3 py-3">기사</th><th className="px-5 py-3 text-right">요금</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((r) => (
                  <tr key={r.shipmentId} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/company/requests/${r.shipmentId}`)}>
                    <td className="px-5 py-4 text-slate-400"><Link to={`/company/requests/${r.shipmentId}`}>#{r.shipmentId}</Link></td>
                    <td className="px-3 py-4"><ShipmentBadge status={r.status} /></td>
                    <td className="max-w-72 px-3 py-4"><Route from={r.pickupAddress} to={r.deliveryAddress} /></td>
                    <td className="px-3 py-4 text-slate-600">{r.cargoType}<br /><span className="text-xs text-slate-400">{vehicleLabel(r.requiredVehicleType)} · {num(r.requiredTonnage, 't')}</span></td>
                    <td className="px-3 py-4 text-slate-600">{dateTime(r.pickupAt)}</td>
                    <td className="px-3 py-4 text-slate-600">{r.driverName ?? '-'}</td>
                    <td className="px-5 py-4 text-right font-bold">{won(r.estimatedFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {/* 모바일 카드 */}
          <div className="space-y-3 md:hidden">
            {data.content.map((r) => (
              <Link key={r.shipmentId} to={`/company/requests/${r.shipmentId}`} className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
                <div className="mb-3 flex items-center justify-between"><ShipmentBadge status={r.status} /><span className="text-xs text-slate-400">#{r.shipmentId} · {dateTime(r.pickupAt)}</span></div>
                <Route from={r.pickupAddress} to={r.deliveryAddress} />
                <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-sm"><span className="text-slate-500">{r.driverName ?? '기사 대기'}</span><b>{won(r.estimatedFee)}</b></div>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => go({ page: p })} />
        </>
      )}
    </>
  )
}
