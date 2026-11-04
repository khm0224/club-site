import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getOpenRequests } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Loading, PageTitle, Pagination, Route } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fee', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }]

// 기사: 배차 대기(REQUESTED) 요청 목록
export default function OpenRequestListPage() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') ?? 'latest'
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchList = async () => {
      setData(null)
      try {
        const res = await getOpenRequests({ sort, page, size: 12 })
        setData(res.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    fetchList()
  }, [sort, page])

  return (
    <>
      <PageTitle title="요청 찾기" desc={data ? `지금 배차를 기다리는 요청 ${data.totalElements}건` : undefined}
        right={
          <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
            {SORTS.map((s) => (
              <button key={s.value} onClick={() => setParams({ sort: s.value })}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${sort === s.value ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{s.label}</button>
            ))}
          </div>
        } />
      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="지금은 대기 중인 요청이 없어요" desc="잠시 후 다시 확인해 주세요." />}
      {data && data.content.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.content.map((r) => (
              <Link key={r.shipmentId} to={`/driver/open/${r.shipmentId}`}
                className="flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md hover:ring-indigo-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">{r.companyName ?? '화주'} · #{r.shipmentId}</p>
                  <p className="text-xs text-slate-500">{num(r.distanceKm, 'km')}</p>
                </div>
                <div className="mt-3"><Route from={r.pickupAddress} to={r.deliveryAddress} /></div>
                <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{r.cargoType}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, 't')}</span>
                  {r.cargoWeight && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{num(r.cargoWeight, 'kg')}</span>}
                </div>
                <div className="mt-auto flex items-end justify-between border-t border-slate-100 pt-4 mt-4">
                  <div className="text-xs text-slate-500">상차 <b className="text-slate-700">{dateTime(r.pickupAt)}</b></div>
                  <p className="text-lg font-extrabold text-indigo-700">{won(r.estimatedFee)}</p>
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ sort, page: p })} />
        </>
      )}
    </>
  )
}
