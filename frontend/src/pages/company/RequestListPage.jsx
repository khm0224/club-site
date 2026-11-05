import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMyRequests } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, Empty, FOCUS, Loading, Pagination, ShipmentBadge, SoonTag, StatusIcon, Tabs, VehicleTag } from '../../components/common/ui'
import { STATUS_COLOR, asPage, dateTime, num, pickupSoon, vehicleLabel, won } from '../../utils/format'

// 사이드바 운송 관리 메뉴에서 들어올 때 제목
const STATUS_TITLE = { REQUESTED: '배차 대기', ASSIGNED: '배차 완료', IN_TRANSIT: '운송 중', COMPLETED: '완료 내역', CANCELED: '취소 내역' }

// 머리 아이콘 타일 색 + 한 줄 설명
const HEAD = {
  REQUESTED: { tile: 'bg-amber-100 text-amber-700', desc: '기사님 수락을 기다리는 요청이에요. 이 단계에선 취소할 수 있어요.' },
  ASSIGNED: { tile: 'bg-indigo-100 text-indigo-700', desc: '기사님이 정해졌어요. 상세에서 연락처를 볼 수 있어요.' },
  IN_TRANSIT: { tile: 'bg-sky-100 text-sky-700', desc: '지금 짐을 싣고 이동 중인 운송이에요.' },
  COMPLETED: { tile: 'bg-emerald-100 text-emerald-700', desc: '하차까지 끝난 운송이에요.' },
  CANCELED: { tile: 'bg-slate-200 text-slate-600', desc: '취소한 요청이에요.' },
}

const TABS = [
  { value: '', label: '전체' },
  ...['REQUESTED', 'ASSIGNED', 'IN_TRANSIT', 'COMPLETED', 'CANCELED'].map((v) => ({
    value: v,
    label: { REQUESTED: '배차 대기', ASSIGNED: '배차 완료', IN_TRANSIT: '운송 중', COMPLETED: '완료', CANCELED: '취소' }[v],
    // 색은 고른 탭에만 (나머지는 회색 아이콘)
    icon: (on) => <StatusIcon status={v} className={`h-4 w-4 ${on ? STATUS_COLOR[v] : 'text-slate-400'}`} />,
  })),
]

/*
 * 화주 요청 목록
 * - 제목 옆에 건수 하나만 (같은 말을 두 줄로 쓰지 않음)
 * - 탭 + 표를 흰 판 하나에 묶음: 탭은 그 판의 머리 (떠 있는 탭 줄 없음)
 * - PC 표는 칸 폭을 비율로 나눠 넓은 화면에서도 경로 칸만 휑하지 않게
 * 데이터: getMyRequests({ status, page, size: 10 }) 그대로
 */
export default function RequestListPage() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    let alive = true // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림
    const fetchList = async () => {
      setData(null)
      setError('')
      try {
        const res = await getMyRequests({ status: status || undefined, page, size: 10 })
        if (alive) setData(asPage(res.data))
      } catch (err) {
        if (alive) setError(errorMessage(err))
      }
    }
    fetchList()
    return () => { alive = false }
  }, [status, page])

  const go = (next) => setParams(Object.fromEntries(Object.entries({ status, page, ...next }).filter(([, v]) => v !== '' && v !== 1)))

  return (
    <>
      {/* 머리: 위치(운송 관리 /) + 상태 아이콘 타일 + 제목 · 건수 + 한 줄 설명 */}
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${HEAD[status]?.tile ?? 'bg-slate-900 text-white'}`} aria-hidden="true">
            {status
              ? <StatusIcon status={status} className="h-7 w-7" animate />
              : <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01" /></svg>}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-slate-500">운송 관리</p>
            <h1 className="mt-0.5 flex items-center gap-2.5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-slate-900">
              {STATUS_TITLE[status] ?? '전체 요청'}
              {data && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[15px] font-bold tabular-nums text-slate-700 ring-1 ring-slate-200">
                  {num(data.totalElements)}<span className="sr-only">건</span>
                </span>
              )}
            </h1>
            <p className="mt-1 hidden text-[15px] text-slate-600 sm:block">{HEAD[status]?.desc ?? '등록한 운송 요청을 한곳에서 봐요.'}</p>
          </div>
        </div>
        <Link to="/company/requests/new" className={`inline-flex h-10 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-[14px] font-semibold text-white hover:bg-indigo-800 lg:hidden ${FOCUS}`}>
          운송 요청하기
        </Link>
      </div>
      <Alert>{error}</Alert>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* 판 머리: 상태 탭 */}
        <Tabs label="상태" items={TABS} value={status} onChange={(v) => go({ status: v, page: 1 })} inCard />

        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty bare title="해당하는 요청이 없어요" />}
        {data && data.content.length > 0 && (
          <>
            {/* PC 표 */}
            <table className="hidden w-full table-fixed text-[16px] md:table">
              <colgroup>
                <col className="w-[7%]" /><col className="w-[11%]" /><col className="w-[31%]" /><col className="w-[16%]" />
                <col className="w-[13%]" /><col className="w-[9%]" /><col className="w-[13%]" />
              </colgroup>
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[14px] text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">번호</th>
                  <th className="px-4 py-3 font-medium">상태</th>
                  <th className="px-4 py-3 font-medium">경로</th>
                  <th className="px-4 py-3 font-medium">화물 · 차량</th>
                  <th className="px-4 py-3 font-medium">상차 일시</th>
                  <th className="px-4 py-3 font-medium">기사</th>
                  <th className="px-6 py-3 font-medium">운송비</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((r) => (
                  <tr key={r.shipmentId} className="cursor-pointer align-middle transition-colors hover:bg-slate-50 motion-reduce:transition-none" onClick={() => navigate(`/company/requests/${r.shipmentId}`)}>
                    <td className="px-6 py-5 text-[15px] tabular-nums text-slate-400">
                      <Link to={`/company/requests/${r.shipmentId}`} onClick={(e) => e.stopPropagation()} className={`rounded hover:text-slate-900 ${FOCUS}`} aria-label={`${r.shipmentId}번 요청 보기`}>{r.shipmentId}</Link>
                    </td>
                    <td className="px-4 py-5"><ShipmentBadge status={r.status} />{pickupSoon(r.status, r.pickupAt) && <div className="mt-1.5"><SoonTag at={r.pickupAt} /></div>}</td>
                    <td className="px-4 py-5">
                      {/* 경로: 출발(채운 점) → 도착(빈 점), 시·구는 진하게 나머지 주소는 옅게 */}
                      <div className="relative space-y-2.5 pl-5">
                        <span className="absolute bottom-[10px] left-[4.5px] top-[10px] w-px bg-slate-300" aria-hidden="true" />
                        <AddrLine addr={r.pickupAddress} label="출발" dot="bg-indigo-600" />
                        <AddrLine addr={r.deliveryAddress} label="도착" dot="border-2 border-indigo-600 bg-white" />
                      </div>
                    </td>
                    <td className="px-4 py-5">
                      <CargoTag type={r.cargoType} />
                      <p className="mt-1.5"><VehicleTag align type={r.requiredVehicleType} label={vehicleLabel(r.requiredVehicleType)} ton={num(r.requiredTonnage, '톤')} /></p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-5 tabular-nums"><When at={r.pickupAt} /></td>
                    <td className="truncate px-4 py-5">{r.driverName ? <span className="font-semibold text-slate-900">{r.driverName}</span> : <span className="text-slate-400">배정 전</span>}</td>
                    <td className={`whitespace-nowrap px-6 py-5 text-[17px] font-bold tabular-nums tracking-tight ${r.status === 'CANCELED' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{won(r.estimatedFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* 휴대폰 목록 */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {data.content.map((r) => (
                <li key={r.shipmentId}>
                  <Link to={`/company/requests/${r.shipmentId}`} className={`block px-4 py-4 ${FOCUS}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center"><ShipmentBadge status={r.status} />{pickupSoon(r.status, r.pickupAt) && <SoonTag at={r.pickupAt} />}</span>
                      <b className={`text-[16px] tabular-nums ${r.status === 'CANCELED' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{won(r.estimatedFee)}</b>
                    </div>
                    <div className="relative mt-3 space-y-2 pl-5">
                      <span className="absolute bottom-[10px] left-[4.5px] top-[10px] w-px bg-slate-300" aria-hidden="true" />
                      <AddrLine addr={r.pickupAddress} label="출발" dot="bg-indigo-600" />
                      <AddrLine addr={r.deliveryAddress} label="도착" dot="border-2 border-indigo-600 bg-white" />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px]">
                      <CargoTag type={r.cargoType} size="sm" />
                      <VehicleTag type={r.requiredVehicleType} label={vehicleLabel(r.requiredVehicleType)} ton={num(r.requiredTonnage, '톤')} />
                    </div>
                    <p className="mt-2 text-[14px] text-slate-500">{r.shipmentId}번 · 상차 {dateTime(r.pickupAt)} · {r.driverName ?? '배정 전'}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => go({ page: p })} />}
    </>
  )
}

/** 주소 한 줄: 앞 두 낱말(시 · 구)은 진하게, 나머지는 옅게 */
function AddrLine({ addr, label, dot }) {
  const words = (addr ?? '-').split(' ')
  return (
    <div className="relative">
      {/* 점은 글줄 밖에 (글줄은 넘치면 말줄임이라 잘림) */}
      <span className={`absolute -left-5 top-[5px] z-10 h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
      <p className="truncate text-[16px] leading-5">
        <span className="sr-only">{label} </span>
        <span className="font-semibold text-slate-900">{words.slice(0, 2).join(' ')}</span>
        {words.length > 2 && <span className="text-slate-600"> {words.slice(2).join(' ')}</span>}
      </p>
    </div>
  )
}

/** 일시: 날짜는 진하게, 시각은 옅게 ("11.04" / "15:43") */
function When({ at }) {
  const [d, t] = dateTime(at).split(' ')
  return (
    <>
      <span className="font-semibold text-slate-900">{d}</span>
      {t && <span className="ml-1.5 text-slate-500">{t}</span>}
    </>
  )
}
