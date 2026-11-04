import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, DispatchBadge, Empty, FOCUS, Loading, Pagination } from '../../components/common/ui'
import { DriverTitle } from '../../components/layout/DriverLayout'
import { dateTime, won } from '../../utils/format'

const FILTERS = [{ value: 'ALL', label: '전체' }, { value: 'ACTIVE', label: '진행 중' }, { value: 'COMPLETED', label: '완료' }, { value: 'CANCELED', label: '취소' }]

// 기사: 내 운송 내역. 한 줄 = 상태·날짜 / 경로 / 화주·금액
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
      <DriverTitle title="운송 내역" desc={data ? `총 ${data.totalElements}건` : '지금까지 맡은 운송'} />

      <div role="radiogroup" aria-label="상태 고르기" className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => {
          const on = filter === f.value
          return (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setParams({ filter: f.value })}
              className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
                on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          )
        })}
      </div>

      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="내역이 없어요" />}
      {data && data.content.length > 0 && (
        <>
          {filter === 'COMPLETED' && (
            <div className="mb-4 flex items-baseline justify-between rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200">
              <p className="text-[15px] text-slate-600">이 페이지 완료 운송비 합계</p>
              <p className="text-[22px] font-bold tabular-nums text-slate-900">{won(total)}</p>
            </div>
          )}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
            {data.content.map((d) => (
              <li key={d.dispatchId} className="px-5 py-4 sm:grid sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-6">
                <div className="flex items-center justify-between gap-3 sm:block">
                  <DispatchBadge status={d.status} />
                  <p className="text-[13px] tabular-nums text-slate-600 sm:mt-1.5">{dateTime(d.completedAt ?? d.canceledAt ?? d.acceptedAt)}</p>
                </div>
                <div className="mt-3 min-w-0 sm:mt-0">
                  <p className="truncate text-[16px] text-slate-900">
                    {d.pickupAddress}
                    <span className="mx-1.5 text-slate-500" aria-label="에서">→</span>
                    {d.deliveryAddress}
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate-600">{d.companyName ?? '화주'} · 운송 #{d.shipmentId}</p>
                </div>
                <p className={`mt-2 text-right text-[18px] font-bold tabular-nums sm:mt-0 ${d.status === 'CANCELED' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(d.estimatedFee)}</p>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ filter, page: p })} />
        </>
      )}
    </>
  )
}
