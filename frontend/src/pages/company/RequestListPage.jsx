import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMyRequests } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, Empty, FOCUS, Loading, Pagination, ShipmentBadge, SoonTag, StatusIcon, Tabs, VehicleTag } from '../../components/common/ui'
import { STATUS_COLOR, asPage, dateTime, num, pickupSoon, toMs, vehicleLabel, won } from '../../utils/format'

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
 * - 검색(주소 · 요청번호 · 기사 이름) · 상차 기간(오늘 · 이번 주 · 이번 달)은 지금 보이는 쪽 안에서만 거름
 *   (서버 검색이 생기기 전까지. 몇 건 중 몇 건인지 같이 보여 줌)
 * 데이터: getMyRequests({ status, page, size: 10 }) 그대로
 */
const PERIODS = [{ value: '', label: '전체 기간' }, { value: 'today', label: '오늘' }, { value: 'week', label: '이번 주' }, { value: 'month', label: '이번 달' }]

/** 상차 기간 [시작, 끝) — 이번 주는 월요일부터 */
function periodRange(p) {
  const now = new Date()
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (p === 'today') return [d0.getTime(), d0.getTime() + 86400000]
  if (p === 'week') {
    const mon = new Date(d0)
    mon.setDate(d0.getDate() - ((d0.getDay() + 6) % 7))
    return [mon.getTime(), mon.getTime() + 7 * 86400000]
  }
  if (p === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime()]
  return null
}
export default function RequestListPage() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [period, setPeriod] = useState('')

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

  // 지금 쪽 안에서 검색 · 기간 거르기
  const words = q.trim().toLowerCase()
  const range = periodRange(period)
  const all = data?.content ?? []
  const rows = all.filter((r) => {
    if (words && ![r.shipmentId, r.pickupAddress, r.deliveryAddress, r.driverName].join(' ').toLowerCase().includes(words)) return false
    if (range) {
      const t = toMs(r.pickupAt)
      if (t == null || t < range[0] || t >= range[1]) return false
    }
    return true
  })
  const filtering = !!words || !!period
  const clearFilter = () => { setQ(''); setPeriod('') }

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

        {/* 검색 · 상차 기간 */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-6">
          <label className="relative min-w-[220px] flex-1 sm:max-w-[360px]">
            <span className="sr-only">요청 검색</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"><path d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" /></svg>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="주소 · 요청번호 · 기사 이름"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-[14px] outline-none placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600"
            />
          </label>
          <div role="radiogroup" aria-label="상차 기간" className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {PERIODS.map((o) => {
              const on = o.value === period
              return (
                <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setPeriod(o.value)}
                  className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-900'}`}>
                  {o.label}
                </button>
              )
            })}
          </div>
          {filtering && data && (
            <p className="text-[13px] text-slate-500">
              이 쪽 <b className="font-semibold tabular-nums text-slate-800">{all.length}</b>건 중 <b className="font-semibold tabular-nums text-slate-800">{rows.length}</b>건
              <button type="button" onClick={clearFilter} className={`ml-2 rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950 ${FOCUS}`}>지우기</button>
            </p>
          )}
        </div>

        {!data && !error && <Loading />}
        {data && all.length === 0 && <Empty bare art={status} title={EMPTY_TEXT[status]?.[0] ?? '해당하는 요청이 없어요'} desc={EMPTY_TEXT[status]?.[1]} />}
        {data && all.length > 0 && rows.length === 0 && (
          <Empty bare title="조건에 맞는 요청이 없어요" desc="검색어나 기간을 바꿔 보세요. 지금 보이는 쪽 안에서만 찾아요."
            action={<button type="button" onClick={clearFilter} className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>검색 조건 지우기</button>} />
        )}
        {data && rows.length > 0 && (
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
                {rows.map((r) => (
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
              {rows.map((r) => (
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

// 상태 탭마다 빈 화면 문구 (그림은 Empty art={status})
const EMPTY_TEXT = {
  REQUESTED: ['배차를 기다리는 요청이 없어요', '새로 요청하면 여기서 기사님을 기다려요.'],
  ASSIGNED: ['배차 완료된 요청이 없어요', '기사님이 수락하면 여기로 와요.'],
  IN_TRANSIT: ['지금 운송 중인 화물이 없어요', '상차가 끝나면 여기서 위치를 볼 수 있어요.'],
  COMPLETED: ['아직 완료된 운송이 없어요', '하차까지 끝난 운송이 여기에 모여요.'],
  CANCELED: ['취소된 요청이 없어요', '취소한 요청이 생기면 여기에 남아요.'],
}
