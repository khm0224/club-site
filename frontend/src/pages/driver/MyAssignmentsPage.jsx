import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getMyAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, AssignmentBadge, CargoTag, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, RouteLines, StatusIcon, Tabs } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { STATUS_COLOR, asPage, dateTime, driveTime, num, toMs, won } from '../../utils/format'

// 탭 아이콘: 진행 중 = 트럭, 완료 = 상자, 취소 = X (색은 고른 탭에만)
// 완료 탭 = 기사 입장의 완료 (하차 완료 DELIVERED + 화주 완료 확인 COMPLETED, 서버 filter=COMPLETED)
const FILTERS = [
  { value: 'ALL', label: '전체' },
  ...[['ACTIVE', '진행 중', 'IN_TRANSIT'], ['COMPLETED', '완료', 'COMPLETED'], ['CANCELLED', '취소', 'CANCELLED']].map(([value, label, s]) => ({
    value, label, icon: (on) => <StatusIcon status={s} className={`h-4 w-4 ${on ? STATUS_COLOR[s] : 'text-slate-400'}`} />,
  })),
]

// 사이드바 기록 메뉴와 같은 이름
const TITLE = { ALL: '전체 내역', ACTIVE: '진행 중 내역', COMPLETED: '완료 내역', CANCELLED: '취소 내역' }
// 머리 타일 아이콘도 사이드바 메뉴와 같게 (전체 = 목록, 나머지 = 상태 아이콘)
const HEAD_STATUS = { ACTIVE: 'IN_TRANSIT', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' }
// 타일 색도 사이드바 상태색과 같게 (진행 중 = 하늘, 완료 = 초록, 취소 = 회색 / 전체 = 기본 검정)
const HEAD_TILE = { ACTIVE: 'bg-sky-100 text-sky-700', COMPLETED: 'bg-emerald-100 text-emerald-700', CANCELLED: 'bg-slate-200 text-slate-600' }
const DESC = { ALL: '지금까지 맡은 운송이에요. 줄을 누르면 자세히 보여요.', ACTIVE: '수락하고 아직 하차 전인 운송이에요.', COMPLETED: '하차까지 끝낸 운송이에요.', CANCELLED: '취소된 운송이에요.' }

/*
 * 기사: 내 운송 내역
 * 한 줄 = 날짜 · 상태 / 경로(시 · 구 진하게) / 화주 · 번호 / 금액
 * 줄을 누르면 그 자리에서 펼쳐 상세(진행 기록 · 받는 분 · 화물 · 차량 · 요청 사항)를 보여 줌 — 목록 응답에 다 있어서 추가 호출 없음
 * 완료 탭에서는 이번 달(하차 완료 시각 기준) 합계를 위에 크게 + 이 페이지 합계
 * 데이터: getMyAssignments({ filter, page, size: 10 }) 그대로
 *   이번 달 합계도 같은 API(filter=COMPLETED, size=10)를 1쪽부터 넘기며 셈. 최신순이라 지난달 이전 것만 나오면 멈춤, 최대 10쪽
 */
const MONTH_MAX_PAGES = 10
export default function MyAssignmentsPage() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'ALL'
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null) // 펼친 줄

  useEffect(() => {
    let alive = true // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림
    const fetchList = async () => {
      setData(null)
      setError('')
      try {
        const res = await getMyAssignments({ filter, page, size: 10 })
        if (alive) setData(asPage(res.data))
      } catch (err) {
        if (alive) setError(errorMessage(err))
      }
    }
    fetchList()
    return () => { alive = false }
  }, [filter, page])

  // 이번 달 완료 합계 (완료 탭일 때만, 쪽을 넘겨도 다시 세지 않음)
  const [month, setMonth] = useState(null)
  useEffect(() => {
    if (filter !== 'COMPLETED') return
    let alive = true
    const start = new Date()
    start.setDate(1)
    start.setHours(0, 0, 0, 0)
    const from = start.getTime()
    const oldLine = from - 7 * 86400000 // 지난달 말에 수락해서 이번 달에 끝낸 것까지 보려고 1주 여유
    const count = async () => {
      let total = 0
      let n = 0
      let capped = false
      for (let p = 1; ; p++) {
        const res = await getMyAssignments({ filter: 'COMPLETED', page: p, size: 10 })
        const items = res.data?.content ?? []
        for (const d of items) {
          const t = toMs(d.deliveredAt)
          if (t != null && t >= from) { total += d.estimatedFare ?? 0; n++ }
        }
        const allOld = items.every((d) => (toMs(d.acceptedAt) ?? 0) < oldLine)
        if (allOld || p >= (res.data?.totalPages ?? 1)) break
        if (p >= MONTH_MAX_PAGES) { capped = true; break }
      }
      if (alive) setMonth({ total, n, capped, m: start.getMonth() + 1 })
    }
    count().catch(() => alive && setMonth({ failed: true }))
    return () => { alive = false }
  }, [filter])

  const done = data?.content.filter((d) => FINISHED.includes(d.assignmentStatus)) ?? []
  const total = done.reduce((a, d) => a + (d.estimatedFare ?? 0), 0)

  return (
    <>
      <PageHead
        tile={HEAD_TILE[filter]}
        icon={HEAD_STATUS[filter] ? <StatusIcon status={HEAD_STATUS[filter]} className="h-6 w-6 sm:h-7 sm:w-7" /> : <LineIcon d={DRIVER_ICON.history} />}
        group="기록"
        title={TITLE[filter] ?? '전체 내역'}
        count={data ? num(data.totalElements) : null}
        desc={`${DESC[filter] ?? DESC.ALL}${filter === 'COMPLETED' && data?.content.length ? ' 이번 달 운송비 합계는 바로 아래에 있어요.' : ''}`}
      />

      {filter === 'COMPLETED' && data && data.content.length > 0 && (
        <div className="mb-4 grid gap-4 rounded-lg bg-slate-900 px-6 py-5 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div aria-live="polite">
            <p className="text-[14px] font-semibold text-slate-300">{month?.m ?? new Date().getMonth() + 1}월 완료 운송비</p>
            <p className="mt-1 text-[30px] font-bold leading-tight tabular-nums tracking-tight">
              {!month ? <span className="text-[18px] font-semibold text-slate-400">계산 중…</span> : month.failed ? <span className="text-[18px] font-semibold text-slate-400">불러오지 못했어요</span> : won(month.total)}
            </p>
            {month && !month.failed && (
              <p className="mt-1 text-[13px] text-slate-400">{month.n}건 · 하차 완료 시각 기준{month.capped ? ' · 최근 100건까지만 셈' : ''}</p>
            )}
          </div>
          <div className="border-t border-slate-700 pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
            <p className="text-[13px] text-slate-400">이 페이지 {done.length}건</p>
            <p className="mt-0.5 text-[18px] font-bold tabular-nums">{won(total)}</p>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* 상태 탭은 휴대폰 · 태블릿에서만 (PC는 사이드바 기록 메뉴가 같은 역할) */}
        <div className="lg:hidden"><Tabs label="상태" items={FILTERS} value={filter} onChange={(v) => setParams({ filter: v })} inCard /></div>
        <Alert>{error}</Alert>
        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty bare art={filter} title={EMPTY_TEXT[filter]?.[0] ?? '내역이 없어요'} desc={EMPTY_TEXT[filter]?.[1]} />}
        {data && data.content.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {data.content.map((d) => {
              const [day, time] = dateTime(d.deliveredAt ?? d.endedAt ?? d.acceptedAt).split(' ')
              const opened = openId === d.shipmentAssignmentId
              const toggle = () => setOpenId(opened ? null : d.shipmentAssignmentId)
              return (
                <li key={d.shipmentAssignmentId}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={opened}
                  aria-controls={`dispatch-${d.shipmentAssignmentId}`}
                  onClick={toggle}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() } }}
                  className={`cursor-pointer px-5 py-4 transition-colors hover:bg-slate-50 motion-reduce:transition-none sm:grid sm:grid-cols-[110px_120px_minmax(0,1fr)_140px_20px] sm:items-center sm:gap-5 sm:px-6 ${opened ? 'bg-slate-50' : ''} ${FOCUS}`}
                >
                  {/* 날짜 */}
                  <p className="hidden tabular-nums sm:block">
                    <span className="font-semibold text-slate-900">{day}</span>
                    {time && <span className="ml-1.5 text-slate-500">{time}</span>}
                  </p>
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <AssignmentBadge status={d.assignmentStatus} />
                    <p className="text-[13px] tabular-nums text-slate-500 sm:hidden">{day} {time}</p>
                  </div>
                  {/* 경로 + 화주 */}
                  <div className="mt-3 min-w-0 sm:mt-0">
                    <RouteLines from={d.pickupAddress} to={d.deliveryAddress} />
                    <p className="mt-2 pl-5 text-[13px] text-slate-500">{d.companyName ?? '화주'} · 운송번호 {d.shipmentId}</p>
                  </div>
                  <p className={`mt-2 text-right text-[18px] font-bold tabular-nums sm:mt-0 ${ENDED_WITHOUT_RUN.includes(d.assignmentStatus) ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{won(d.estimatedFare)}</p>
                  <svg viewBox="0 0 24 24" className={`hidden h-5 w-5 text-slate-400 transition-transform motion-reduce:transition-none sm:block ${opened ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </div>
                {opened && <Detail d={d} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => setParams({ filter, page: p })} />}
    </>
  )
}

// 하차까지 끝난 배차 · 운행 없이 끝난 배차 (assignmentStatus)
const FINISHED = ['DELIVERED', 'COMPLETED']
const ENDED_WITHOUT_RUN = ['CANCELLED', 'REJECTED']
// 진행 기록: 있는 단계만 시각과 함께. endedAt 은 끝난 이유에 따라 이름이 다름 (완료 확인 · 취소 · 거절)
const LOG = [['acceptedAt', '수락'], ['departedAt', '출발'], ['pickedUpAt', '상차'], ['deliveredAt', '하차'], ['endedAt', '종료']]
const END_LABEL = { COMPLETED: '완료 확인', CANCELLED: '취소', REJECTED: '거절' }

/** 펼친 상세 — 목록 응답(AssignmentResponse)에 들어 있는 값만 씀 */
function Detail({ d }) {
  const active = ![...FINISHED, ...ENDED_WITHOUT_RUN].includes(d.assignmentStatus)
  const cancelled = ENDED_WITHOUT_RUN.includes(d.assignmentStatus)
  const time = driveTime(d.distanceKm)
  return (
    <div id={`dispatch-${d.shipmentAssignmentId}`} className="border-t border-slate-100 bg-slate-50 px-5 pb-5 pt-4 sm:px-6 sm:pl-[256px]">
      <ol className="flex flex-wrap gap-x-6 gap-y-2" aria-label="진행 기록">
        {LOG.filter(([k]) => d[k]).map(([k, label]) => (
          <li key={k} className="text-[14px]">
            <span className={`font-semibold ${k === 'endedAt' && cancelled ? 'text-rose-700' : 'text-slate-900'}`}>{k === 'endedAt' ? END_LABEL[d.assignmentStatus] ?? label : label}</span>
            <span className="ml-1.5 tabular-nums text-slate-500">{dateTime(d[k])}</span>
          </li>
        ))}
      </ol>
      <dl className="mt-4 grid gap-x-8 gap-y-2.5 text-[15px] sm:grid-cols-2 xl:grid-cols-3">
        <Item label="상차 예정">{dateTime(d.pickupAt)}</Item>
        <Item label="도착 기한">{dateTime(d.deliveryDueAt)}</Item>
        <Item label="거리">{num(d.distanceKm, 'km')}{time && <span className="ml-1.5 text-slate-500">· {time}</span>}</Item>
        <Item label="화물"><span className="inline-flex flex-wrap items-center gap-2"><CargoTag type={d.cargoType} temperature={d.cargoTemperature} fragile={d.fragile} size="sm" /><span className="text-slate-600">{num(d.cargoWeightKg, 'kg')}</span></span></Item>
        <Item label="내 차량">{d.plateNumber ?? '-'}</Item>
        <Item label="받는 분">{d.deliveryContactName ?? '-'}{d.deliveryContactPhone && <span className="ml-1.5 tabular-nums text-slate-500">{d.deliveryContactPhone}</span>}</Item>
        <div className="sm:col-span-2 xl:col-span-3"><Item label="요청 사항">{d.notes || '-'}</Item></div>
      </dl>
      {active && (
        <Link to="/driver/ongoing" className={`mt-4 inline-flex h-10 items-center rounded-lg bg-indigo-700 px-4 text-[14px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
          진행 중 화면에서 처리하기
        </Link>
      )}
    </div>
  )
}

function Item({ label, children }) {
  return (
    <div className="grid grid-cols-[76px_minmax(0,1fr)] items-baseline gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="break-words font-medium text-slate-900">{children}</dd>
    </div>
  )
}

// 필터마다 빈 화면 문구 (그림은 Empty art={filter})
const EMPTY_TEXT = {
  ACTIVE: ['진행 중인 운송이 없어요', '요청 찾기에서 맞는 공고에 지원해 보세요.'],
  COMPLETED: ['아직 완료한 운송이 없어요', '하차까지 끝낸 운송이 여기에 모여요.'],
  CANCELLED: ['취소된 운송이 없어요', '취소한 배차가 생기면 여기에 남아요.'],
}
