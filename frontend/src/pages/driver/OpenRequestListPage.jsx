import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getOpenRequests } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, Empty, FOCUS, Loading, Pagination, Tabs, VehicleTag } from '../../components/common/ui'
import { DriverTitle } from '../../components/layout/DriverLayout'
import { dateTime, num, vehicleLabel, won } from '../../utils/format'

const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fee', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }]

// 기사: 배차 대기(REQUESTED) 요청 목록. 카드 순서는 요금(가장 크게) → 출발 → 도착 → 상차 일시 → 조건 (design.md 4.6)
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
      <DriverTitle title="요청 찾기" desc={data ? `배차를 기다리는 요청 ${data.totalElements}건` : '배차를 기다리는 요청'} />

      <Tabs label="정렬" items={SORTS} value={sort} onChange={(v) => setParams({ sort: v })} />

      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data && data.content.length === 0 && <Empty title="지금은 대기 중인 요청이 없어요" desc="잠시 후 다시 확인해 주세요." />}
      {data && data.content.length > 0 && (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {data.content.map((r) => (
              <li key={r.shipmentId}>
                <Link
                  to={`/driver/open/${r.shipmentId}`}
                  className={`block rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-400 motion-reduce:transition-none ${FOCUS}`}
                >
                  {/* 요금이 제일 먼저, 제일 크게 */}
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[26px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(r.estimatedFee)}</p>
                    <p className="pt-1 text-right text-[13px] leading-snug text-slate-600 tabular-nums">
                      상차 <b className="font-semibold text-slate-900">{dateTime(r.pickupAt)}</b>
                      <br />
                      {num(r.distanceKm, 'km')}
                    </p>
                  </div>

                  {/* 출발 → 도착: 세로 선으로 잇기 */}
                  <ol className="relative mt-4 space-y-2.5 pl-5 text-[16px] text-slate-900">
                    <span className="absolute bottom-2.5 left-[5px] top-2.5 w-px bg-slate-300" aria-hidden="true" />
                    <li className="relative">
                      <span className="absolute -left-5 top-[7px] h-[11px] w-[11px] rounded-full bg-indigo-600" aria-hidden="true" />
                      <span className="sr-only">출발 </span>{r.pickupAddress}
                    </li>
                    <li className="relative">
                      <span className="absolute -left-5 top-[7px] h-[11px] w-[11px] rounded-full border-2 border-indigo-600 bg-white" aria-hidden="true" />
                      <span className="sr-only">도착 </span>{r.deliveryAddress}
                    </li>
                  </ol>

                  {/* 조건 한 줄 + 화주 */}
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[14px]">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      <CargoTag type={r.cargoType} size="sm" />
                      <VehicleTag type={r.requiredVehicleType} label={vehicleLabel(r.requiredVehicleType)} ton={num(r.requiredTonnage, '톤')} />
                      {r.cargoWeight ? <span className="text-slate-600">{num(r.cargoWeight, 'kg')}</span> : null}
                    </div>
                    <p className="shrink-0 text-slate-500">{r.companyName ?? '화주'}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ sort, page: p })} />
        </>
      )}
    </>
  )
}
