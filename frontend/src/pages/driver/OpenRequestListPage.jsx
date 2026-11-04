import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptRequest, getOpenRequests } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, RouteLines, Tabs, VehicleTag } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { dateTime, dayLabel, num, vehicleLabel, won } from '../../utils/format'

const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fee', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }]

/** km당 단가 — 5km 미만 짧은 일은 단가가 부풀려 보여서 안 보여 줌 */
const perKm = (fee, km) => (fee && km >= 5 ? Math.round(fee / km / 10) * 10 : null)

/*
 * 기사: 배차 대기(REQUESTED) 요청 목록 — 목록만 보고도 수락할 수 있게
 * 한 줄 = 운송비(+km당) | 상차 언제 | 출발 · 도착 전체 주소 | 화물 · 차량 · 무게 · 화주 | 거리 | [수락하기] [상세]
 * 수락 조건(운행 가능 · 맞는 차량)은 서버가 수락할 때 확인 → 안 되면 그 이유를 위에 띄움
 * 데이터: getOpenRequests({ sort, page, size: 12 }) / acceptRequest(id) 그대로 (상세 화면과 같은 수락 API)
 */
export default function OpenRequestListPage() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') ?? 'latest'
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [reload, setReload] = useState(0)
  const navigate = useNavigate()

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
  }, [sort, page, reload])

  // 목록에서 바로 수락: 핵심 내용을 한 번 더 보여 주고 확인
  const onAccept = async (r) => {
    const msg = `${won(r.estimatedFee)} · ${num(r.distanceKm, 'km')}\n${r.pickupAddress} → ${r.deliveryAddress}\n상차 ${dateTime(r.pickupAt)}\n\n이 요청을 수락할까요?`
    if (!window.confirm(msg)) return
    setBusyId(r.shipmentId)
    setError('')
    try {
      await acceptRequest(r.shipmentId)
      navigate('/driver/ongoing')
    } catch (err) {
      setError(errorMessage(err)) // 이미 다른 기사가 수락 · 운행 불가 · 맞는 차량 없음 등
      window.scrollTo({ top: 0, behavior: 'smooth' })
      setReload((n) => n + 1) // 최신 목록 다시
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.open} />}
        group="일감"
        title="요청 찾기"
        count={data ? num(data.totalElements) : null}
        desc="조건을 보고 바로 수락하세요. 운행 상태가 켜져 있고 맞는 차량이 있어야 수락돼요."
      />
      <div className="mb-4"><Alert>{error}</Alert></div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <Tabs label="정렬" items={SORTS} value={sort} onChange={(v) => setParams({ sort: v })} inCard />

        {/* PC 머리줄 */}
        {data && data.content.length > 0 && (
          <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3 text-[14px] text-slate-500 xl:grid`}>
            <span>운송비</span><span>상차</span><span>출발 → 도착</span><span>화물 · 차량</span><span>거리</span><span />
          </div>
        )}

        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty bare title="지금은 대기 중인 일감이 없어요" desc="잠시 후 다시 확인해 주세요." />}
        {data && data.content.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {data.content.map((r) => {
              const unit = perKm(r.estimatedFee, r.distanceKm)
              const day = dayLabel(r.pickupAt)
              const time = dateTime(r.pickupAt).split(' ')[1]
              const busy = busyId === r.shipmentId
              return (
                <li key={r.shipmentId} className={`px-5 py-5 xl:px-6 ${COLS} xl:items-center`}>
                  {/* 운송비 + (휴대폰) 상차 */}
                  <div className="flex items-start justify-between gap-3 xl:block">
                    <div>
                      <p className="text-[24px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(r.estimatedFee)}</p>
                      {unit && <p className="mt-1.5 text-[14px] font-semibold tabular-nums text-indigo-700">km당 {num(unit)}원</p>}
                    </div>
                    <When day={day} time={time} className="text-right xl:hidden" />
                  </div>

                  <When day={day} time={time} className="hidden xl:block" />

                  {/* 출발 · 도착 전체 주소 */}
                  <div className="mt-4 min-w-0 xl:mt-0">
                    <RouteLines from={r.pickupAddress} to={r.deliveryAddress} />
                  </div>

                  {/* 화물 · 차량 · 무게 · 화주 */}
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] xl:mt-0 xl:block xl:space-y-1.5">
                    <CargoTag type={r.cargoType} size="sm" />
                    <p className="flex flex-wrap items-center gap-x-2">
                      <VehicleTag type={r.requiredVehicleType} label={vehicleLabel(r.requiredVehicleType)} ton={num(r.requiredTonnage, '톤')} />
                      {r.cargoWeight ? <span className="text-slate-500">· {num(r.cargoWeight, 'kg')}</span> : null}
                    </p>
                    <p className="text-slate-500">{r.companyName ?? '화주'}</p>
                  </div>

                  {/* 거리 */}
                  <p className="mt-2 text-[15px] text-slate-600 xl:mt-0 xl:text-[18px] xl:font-bold xl:tabular-nums xl:text-slate-900">
                    <span className="xl:hidden">거리 </span>{num(r.distanceKm, 'km')}
                  </p>

                  {/* 바로 수락 + 상세 */}
                  <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 xl:mt-0 xl:grid-cols-1">
                    <button
                      type="button"
                      onClick={() => onAccept(r)}
                      disabled={busy || busyId != null}
                      className={`h-12 rounded-lg bg-indigo-700 text-[16px] font-bold text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 disabled:opacity-60 motion-reduce:transition-none xl:h-11 ${FOCUS}`}
                    >
                      {busy ? '수락 중…' : '바로 수락'}
                    </button>
                    <Link
                      to={`/driver/open/${r.shipmentId}`}
                      className={`inline-flex h-12 items-center justify-center rounded-lg px-4 text-[15px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 xl:h-9 xl:ring-0 xl:underline xl:underline-offset-4 ${FOCUS}`}
                    >
                      상세 보기
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ sort, page: p })} />}
    </>
  )
}

// PC(1280px 이상) 칸 나누기 — 머리줄과 행이 같은 값을 씀
const COLS = 'xl:grid xl:grid-cols-[140px_100px_minmax(0,1fr)_180px_70px_120px] xl:gap-5'

/** 상차 언제: "오늘"·"내일"은 색 칩, 그 밖은 날짜 글자 + 시각 크게 */
function When({ day, time, className = '' }) {
  return (
    <div className={className}>
      <span
        className={`inline-block rounded-md py-0.5 text-[13px] font-bold ${
          day.today ? 'bg-rose-100 px-2 text-rose-700' : day.near ? 'bg-indigo-100 px-2 text-indigo-700' : day.past ? 'bg-slate-100 px-2 text-slate-500' : 'text-slate-600'
        }`}
      >
        {day.text}
      </span>
      <p className="mt-1 text-[20px] font-bold leading-none tabular-nums text-slate-900">{time ?? '-'}</p>
    </div>
  )
}
