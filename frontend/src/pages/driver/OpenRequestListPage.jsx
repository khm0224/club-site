import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptRequest, getOpenRequests } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, RouteLines, Tabs, VehicleTag } from '../../components/common/ui'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { asPage, dateTime, dayLabel, driveTime, num, perKm, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

// perkm(km당 높은 순)은 서버 정렬이 없어서 최신순으로 받은 이 페이지 안에서만 다시 정렬
const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fee', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }, { value: 'perkm', label: 'km당 높은 순' }]

/*
 * 기사: 배차 대기(REQUESTED) 요청 목록 — 목록만 보고도 수락할 수 있게
 * 한 줄 = 운송비(+km당) | 상차 언제 | 출발 · 도착 전체 주소 | 화물 · 차량 · 무게 · 화주 | 거리 | [수락하기] [상세]
 * 수락 조건(운행 가능 · 맞는 차량)은 서버가 수락할 때 확인 → 안 되면 그 이유를 위에 띄움
 * 기사 인증 전이면 [바로 수락] 대신 [인증 후 수락] 링크 (서버도 403으로 막음). 인증 상태는 레이아웃이 불러 둔 /api/users/me
 * 데이터: getOpenRequests({ sort, page, size: 12 }) / acceptRequest(id) 그대로 (상세 화면과 같은 수락 API)
 * km당 높은 순: 서버에는 sort=latest 로 보내고 받은 12건을 화면에서 정렬 (5km 미만은 맨 뒤)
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
  const [confirm, confirmDialog] = useConfirm()
  const apiSort = sort === 'perkm' ? 'latest' : sort
  // me: undefined = 불러오는 중, null = 실패 → 둘 다 잠그지 않고 서버 응답에 맡김
  const { me } = useLayoutMe()
  const locked = me != null && me.verificationStatus !== 'APPROVED'

  useEffect(() => {
    let alive = true // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림
    const fetchList = async () => {
      setData(null)
      try {
        const res = await getOpenRequests({ sort: apiSort, page, size: 12 })
        if (alive) setData(asPage(res.data))
      } catch (err) {
        if (alive) setError(errorMessage(err))
      }
    }
    fetchList()
    return () => { alive = false }
  }, [apiSort, page, reload])

  // 목록에서 바로 수락: 핵심 내용을 한 번 더 보여 주고 확인
  const onAccept = async (r) => {
    const ok = await confirm({
      title: '이 요청을 수락할까요?',
      desc: '수락하면 바로 진행 중으로 넘어가요.',
      rows: [['운송비', won(r.estimatedFee)], ['거리', num(r.distanceKm, 'km')], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['상차', dateTime(r.pickupAt)]],
      okLabel: '수락하기',
    })
    if (!ok) return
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

  const rows = data?.content ?? []
  const shown = sort === 'perkm'
    ? [...rows].sort((a, b) => (perKm(b.estimatedFee, b.distanceKm) ?? -1) - (perKm(a.estimatedFee, a.distanceKm) ?? -1))
    : rows

  return (
    <>
      {confirmDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.open} />}
        group="일감"
        title="요청 찾기"
        count={data ? num(data.totalElements) : null}
        desc="조건을 보고 바로 수락하세요. 운행 상태가 켜져 있고 맞는 차량이 있어야 수락돼요."
      />
      <div className="mb-4"><Alert>{error}</Alert></div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <Tabs label="정렬" items={SORTS} value={sort} onChange={(v) => { setError(''); setParams({ sort: v }) }} inCard />
        {sort === 'perkm' && rows.length > 0 && (
          <p className="border-b border-slate-100 px-5 py-2.5 text-[13px] text-slate-500 xl:px-6">
            지금 보이는 {rows.length}건 안에서 km당 단가가 높은 순으로 정렬했어요. 5km 미만 짧은 일은 맨 뒤에 있어요.
          </p>
        )}

        {/* PC 머리줄 */}
        {data && data.content.length > 0 && (
          <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3 text-[14px] text-slate-500 xl:grid`}>
            <span>운송비</span><span>상차</span><span>출발 → 도착</span><span>화물 · 차량</span><span>거리 · 운행</span><span />
          </div>
        )}

        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty bare title="지금은 대기 중인 일감이 없어요" desc="잠시 후 다시 확인해 주세요." />}
        {data && data.content.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {shown.map((r) => {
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
                  <div className="mt-2 text-[15px] text-slate-600 xl:mt-0">
                    <span className="xl:hidden">거리 </span>
                    <span className="xl:block xl:text-[18px] xl:font-bold xl:tabular-nums xl:text-slate-900">{num(r.distanceKm, 'km')}</span>
                    {driveTime(r.distanceKm) && (
                      <span className="tabular-nums xl:mt-1 xl:block xl:whitespace-nowrap xl:text-[13px] xl:text-slate-500">
                        <span className="xl:hidden"> · </span>{driveTime(r.distanceKm)}
                      </span>
                    )}
                  </div>

                  {/* 바로 수락 + 상세 */}
                  <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 xl:mt-0 xl:grid-cols-1">
                    {locked ? (
                      <Link
                        to="/driver/verify"
                        className={`inline-flex h-12 flex-col items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 xl:h-11 ${FOCUS}`}
                      >
                        <span className="text-[15px] font-bold">인증 후 수락</span>
                        <span className="text-[12px] text-slate-500">기사 인증하러 가기</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAccept(r)}
                        disabled={busy || busyId != null}
                        className={`h-12 rounded-lg bg-indigo-700 text-[16px] font-bold text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 disabled:opacity-60 motion-reduce:transition-none xl:h-11 ${FOCUS}`}
                      >
                        {busy ? '수락 중…' : '바로 수락'}
                      </button>
                    )}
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
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { setError(''); setParams({ sort, page: p }) }} />}
    </>
  )
}

// PC(1280px 이상) 칸 나누기 — 머리줄과 행이 같은 값을 씀
const COLS = 'xl:grid xl:grid-cols-[140px_100px_minmax(0,1fr)_180px_96px_120px] xl:gap-5'

/** 상차 언제: "오늘"(빨강) · "내일"(남색)은 점 + 색 글자, 그 밖은 회색 날짜 + 시각 크게 */
function When({ day, time, className = '' }) {
  return (
    <div className={className}>
      <span className={`inline-flex items-center gap-1.5 text-[13px] font-bold ${day.today ? 'text-rose-600' : day.near ? 'text-indigo-700' : 'text-slate-500'}`}>
        {(day.today || day.near) && <span className={`h-1.5 w-1.5 rounded-full ${day.today ? 'bg-rose-500' : 'bg-indigo-500'}`} aria-hidden="true" />}
        {day.text}
      </span>
      <p className="mt-1 text-[20px] font-bold leading-none tabular-nums text-slate-900">{time ?? '-'}</p>
    </div>
  )
}
