import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Card, DispatchBadge, Empty, Loading, PageTitle, Pagination, Route } from '../../components/common/ui'
import { dateTime, won } from '../../utils/format'

const FILTERS = [{ value: 'ALL', label: '전체' }, { value: 'ACTIVE', label: '진행 중' }, { value: 'COMPLETED', label: '완료' }, { value: 'CANCELED', label: '취소' }]

// 기사: 내 운송 내역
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

  const total = data?.content.filter((d) => d.status === 'COMPLETED').reduce((a, d) => a + d.estimatedFee, 0)

  return (
    <>
      <PageTitle title="운송 내역" desc={data ? `총 ${data.totalElements}건` : undefined} />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-slate-200/70">
        {FILTERS.map((f) => (
          <button key={f.value} onClick={() => setParams({ filter: f.value })}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${filter === f.value ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{f.label}</button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="내역이 없어요" />}
      {data && data.content.length > 0 && (
        <>
          {filter === 'COMPLETED' && <p className="mb-3 text-sm text-slate-500">이 페이지 완료 운송비 합계 <b className="text-indigo-700">{won(total)}</b></p>}
          <Card className="divide-y divide-slate-100 p-0">
            {data.content.map((d) => (
              <div key={d.dispatchId} className="flex flex-col gap-2 px-5 py-4 lg:flex-row lg:items-center lg:gap-6">
                <div className="flex items-center gap-3 lg:w-36"><DispatchBadge status={d.status} /><span className="text-xs text-slate-500">#{d.shipmentId}</span></div>
                <div className="min-w-0 flex-1 overflow-hidden"><Route from={d.pickupAddress} to={d.deliveryAddress} compact /></div>
                <div className="text-sm text-slate-500 lg:w-40">{d.companyName ?? '-'}</div>
                <div className="text-sm text-slate-500 lg:w-28">{dateTime(d.completedAt ?? d.canceledAt ?? d.acceptedAt)}</div>
                <div className="font-bold lg:w-28 lg:text-right">{won(d.estimatedFee)}</div>
              </div>
            ))}
          </Card>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ filter, page: p })} />
        </>
      )}
    </>
  )
}
