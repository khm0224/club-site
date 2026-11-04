import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMyRequests } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Empty, FOCUS, Loading, Pagination, ShipmentBadge, Tabs } from '../../components/common/ui'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

const TABS = [
  { value: '', label: '전체' }, { value: 'REQUESTED', label: '배차 대기' }, { value: 'ASSIGNED', label: '배차 완료' },
  { value: 'IN_TRANSIT', label: '운송 중' }, { value: 'COMPLETED', label: '완료' }, { value: 'CANCELED', label: '취소' },
]

// 화주 요청 목록: PC에서는 표(여러 건을 훑어보고 비교), 휴대폰에서는 한 건씩 줄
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
      <AppTitle
        title="요청 목록"
        desc={data ? `${TABS.find((t) => t.value === status)?.label ?? '전체'} ${data.totalElements}건` : '등록한 운송 요청'}
        right={
          <Link to="/company/requests/new" className={`inline-flex h-10 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-[14px] font-semibold text-white hover:bg-indigo-800 lg:hidden ${FOCUS}`}>
            운송 요청하기
          </Link>
        }
      />

      <Tabs label="상태" items={TABS} value={status} onChange={(v) => go({ status: v, page: 1 })} />

      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="해당하는 요청이 없어요" />}
      {data && data.content.length > 0 && (
        <>
          {/* PC 표 */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-[14px]">
              <thead className="border-b border-slate-200 text-left text-[13px] font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">상태</th>
                  <th className="px-3 py-3 font-semibold">경로</th>
                  <th className="px-3 py-3 font-semibold">화물 · 차량</th>
                  <th className="px-3 py-3 font-semibold">상차</th>
                  <th className="px-3 py-3 font-semibold">기사</th>
                  <th className="px-5 py-3 text-right font-semibold">운송비</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((r) => (
                  <tr key={r.shipmentId} className="cursor-pointer align-top transition-colors hover:bg-slate-50 motion-reduce:transition-none" onClick={() => navigate(`/company/requests/${r.shipmentId}`)}>
                    <td className="px-5 py-4">
                      <ShipmentBadge status={r.status} />
                      <Link to={`/company/requests/${r.shipmentId}`} onClick={(e) => e.stopPropagation()} className={`mt-1.5 block rounded text-[13px] tabular-nums text-slate-600 hover:text-slate-900 ${FOCUS}`}>
                        요청 #{r.shipmentId}
                      </Link>
                    </td>
                    <td className="max-w-80 px-3 py-4">
                      <p className="truncate text-[15px] text-slate-900"><span className="mr-1.5 text-[12px] font-semibold text-slate-500">출발</span>{r.pickupAddress}</p>
                      <p className="mt-1 truncate text-[15px] text-slate-900"><span className="mr-1.5 text-[12px] font-semibold text-slate-500">도착</span>{r.deliveryAddress}</p>
                    </td>
                    <td className="px-3 py-4 text-slate-700">
                      {r.cargoType}
                      <p className="mt-1 text-[13px] text-slate-600">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 tabular-nums text-slate-700">{dateTime(r.pickupAt)}</td>
                    <td className="px-3 py-4 text-slate-700">{r.driverName ?? <span className="text-slate-500">대기 중</span>}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-[16px] font-bold tabular-nums text-slate-900">{won(r.estimatedFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 휴대폰 목록 */}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white md:hidden">
            {data.content.map((r) => (
              <li key={r.shipmentId}>
                <Link to={`/company/requests/${r.shipmentId}`} className={`block px-4 py-4 ${FOCUS}`}>
                  <div className="flex items-center justify-between gap-3">
                    <ShipmentBadge status={r.status} />
                    <span className="text-[13px] tabular-nums text-slate-600">상차 {dateTime(r.pickupAt)}</span>
                  </div>
                  <p className="mt-2.5 truncate text-[15px] text-slate-900">{r.pickupAddress}</p>
                  <p className="truncate text-[15px] text-slate-900"><span className="text-slate-500" aria-label="에서">→ </span>{r.deliveryAddress}</p>
                  <div className="mt-2.5 flex items-baseline justify-between">
                    <span className="text-[14px] text-slate-600">{r.driverName ?? '기사 대기'} · #{r.shipmentId}</span>
                    <b className="text-[16px] tabular-nums text-slate-900">{won(r.estimatedFee)}</b>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => go({ page: p })} />
        </>
      )}
    </>
  )
}
