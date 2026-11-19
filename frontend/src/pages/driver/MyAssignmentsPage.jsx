import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getAssignmentRating, getMyAssignments, rateShipper } from '../../api/assignmentApi'
import RatingPanel from '../../components/common/RatingPanel'
import ReportButton from '../../components/report/ReportButton'
import { errorMessage } from '../../api/axios'
import { Alert, AssignmentBadge, Button, CargoTag, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, RouteLines, StatusIcon, Tabs } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { STATUS_COLOR, asPage, dateTime, driveTime, fullDateTime, num, toMs, won } from '../../utils/format'

// 탭 아이콘: 진행 중 = 트럭, 완료 = 상자, 취소 = X (색은 고른 탭에만)
// 완료 탭 = 기사 입장의 완료 (하차 완료 DELIVERED + 화주 완료 확인 COMPLETED, 서버 filter=COMPLETED)
const FILTERS = [
  { value: 'ALL', label: '전체' },
  ...[['ACTIVE', '진행 중', 'IN_TRANSIT'], ['COMPLETED', '완료', 'COMPLETED'], ['CANCELLED', '취소', 'CANCELLED']].map(([value, label, s]) => ({
    value, label, icon: (on) => <StatusIcon status={s} className={`h-4 w-4 ${on ? STATUS_COLOR[s] : 'text-slate-400'}`} />,
  })),
]
const FILTER_VALUES = FILTERS.map((f) => f.value)

// 사이드바 기록 메뉴와 같은 이름
const TITLE = { ALL: '전체 내역', ACTIVE: '진행 중 내역', COMPLETED: '완료 내역', CANCELLED: '취소 내역' }
// 머리 타일 아이콘도 사이드바 메뉴와 같게 (전체 = 목록, 나머지 = 상태 아이콘)
const HEAD_STATUS = { ACTIVE: 'IN_TRANSIT', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' }
// 타일 색도 사이드바 상태색과 같게 (진행 중 = 하늘, 완료 = 초록, 취소 = 회색 / 전체 = 기본 검정)
const HEAD_TILE = { ACTIVE: 'bg-sky-100 text-sky-700', COMPLETED: 'bg-emerald-100 text-emerald-700', CANCELLED: 'bg-slate-200 text-slate-600' }
const DESC = { ALL: '지금까지 맡은 운송이에요. 줄을 누르면 자세히 보여요.', ACTIVE: '수락하고 아직 하차 전인 운송이에요.', COMPLETED: '하차까지 끝낸 운송이에요.', CANCELLED: '취소된 운송이에요.' }

// 올해 것은 "11.09 14:02" 그대로, 다른 해 것만 "2025.11.09 14:02" (해가 바뀌어도 헷갈리지 않게)
const when = (s) => {
  const t = toMs(s)
  return t != null && new Date(t).getFullYear() !== new Date().getFullYear() ? fullDateTime(s) : dateTime(s)
}

// 주소의 filter · page 가 이상하면 기본값으로 (filter 는 FILTERS 값만, page 는 1 이상 정수만)
const cleanFilter = (v) => (v != null && FILTER_VALUES.includes(v) ? v : 'ALL')
const cleanPage = (v) => (v != null && /^\d+$/.test(v) && Number(v) >= 1 ? Number(v) : 1)

/*
 * 기사: 내 운송 내역
 * 한 줄 = 날짜 · 상태 / 경로(시 · 구 진하게) / 화주 · 번호 / 금액
 * 줄을 누르면 그 자리에서 펼쳐 상세(진행 기록 · 받는 분 · 화물 · 차량 · 요청 사항)를 보여 줌 — 목록 응답에 다 있어서 추가 호출 없음
 *   키보드 · 화면 낭독기는 금액 옆 화살표 버튼(aria-expanded)으로 펼침. 휴대폰에서는 이 버튼이 숨어 있다가 키보드 포커스가 오면 보임
 * 완료 탭에서는 이번 달(하차 완료 시각 기준) 합계를 위에 크게 + 이 페이지 합계
 * 데이터: getMyAssignments({ filter, page, size: 10 }) 그대로
 *   탭 · 쪽을 바꾸는 동안 이전 목록 · 쪽 이동 · 합계 띠는 흐리게 남겨 둠(aria-busy, 높이 그대로). 쪽 이동으로 새 쪽이 오면 목록으로 포커스
 *   이번 달 합계도 같은 API(filter=COMPLETED, size=10)를 1쪽부터 넘기며 셈. 최신순이라 지난달 이전 것만 나오면 멈춤, 최대 10쪽
 *   한 번 센 합계는 이 화면에 있는 동안 기억(탭을 오가도 다시 세지 않음). "다시 계산"을 누를 때만 새로 셈
 */
const PAGE_SIZE = 10
const MONTH_MAX_PAGES = 10
export default function MyAssignmentsPage() {
  const [params, setParams] = useSearchParams()
  const rawFilter = params.get('filter')
  const rawPage = params.get('page')
  const filter = cleanFilter(rawFilter)
  const page = cleanPage(rawPage)
  const urlBad = (rawFilter != null && rawFilter !== filter) || (rawPage != null && rawPage !== String(page))

  // 이상한 주소는 고친 값으로 바꿔 둠 (뒤로 가기 기록은 남기지 않음)
  useEffect(() => {
    if (urlBad) setParams({ filter, page: String(page) }, { replace: true })
  }, [urlBad, filter, page, setParams])

  const [data, setData] = useState(null) // 마지막으로 받은 목록 + 어느 탭 · 쪽 것인지(key, filter)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('') // 목록 불러오기 실패 → 안내 + 다시 불러오기
  const [retrying, setRetrying] = useState(false)
  const [reload, setReload] = useState(0)
  const [openId, setOpenId] = useState(null) // 펼친 줄
  const listRef = useRef(null)
  const retryRef = useRef(null)
  const pendingFocus = useRef(false) // 쪽 이동을 눌렀으면 새 쪽이 왔을 때 목록으로 포커스 · 스크롤

  useEffect(() => {
    let alive = true // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림. 불러오는 동안 이전 목록은 그대로
    const fetchList = async () => {
      setLoading(true)
      try {
        const res = await getMyAssignments({ filter, page, size: PAGE_SIZE })
        if (alive) { setData({ ...asPage(res.data), key: `${filter}|${page}`, filter }); setError('') }
      } catch (err) {
        if (alive) setError(errorMessage(err))
      } finally {
        if (alive) { setLoading(false); setRetrying(false) }
      }
    }
    fetchList()
    return () => { alive = false }
  }, [filter, page, reload])

  // 쪽 이동 뒤 새 쪽이 오면 목록 머리로 스크롤(움직임 줄이기면 바로) + 포커스. 실패하면 다시 불러오기 버튼으로
  useEffect(() => {
    if (!pendingFocus.current || loading || retrying) return
    pendingFocus.current = false
    if (error) { retryRef.current?.focus(); return }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    listRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    listRef.current?.focus({ preventScroll: true })
  }, [loading, retrying, error])

  // 이번 달 완료 합계 (완료 탭일 때만). monthRun 이 바뀔 때(다시 계산)만 새로 셈
  const [month, setMonth] = useState(null)
  const [monthRun, setMonthRun] = useState(0)
  const [recounting, setRecounting] = useState(false) // "다시 계산" 중 (버튼을 그대로 두어 포커스가 사라지지 않게)
  const monthDone = useRef(-1) // 다 센 monthRun 번호 → 같은 번호면 탭을 오가도 다시 세지 않음
  const stripRef = useRef(null)
  const monthFocus = useRef(false) // "다시 계산"을 눌러 성공하면 합계로 포커스 (버튼이 사라지므로)
  useEffect(() => {
    if (filter !== 'COMPLETED' || monthDone.current === monthRun) return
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
        const res = await getMyAssignments({ filter: 'COMPLETED', page: p, size: PAGE_SIZE })
        const items = res.data?.content ?? []
        for (const d of items) {
          const t = toMs(d.deliveredAt)
          if (t != null && t >= from) { total += d.estimatedFare ?? 0; n++ }
        }
        const allOld = items.every((d) => (toMs(d.acceptedAt) ?? 0) < oldLine)
        if (allOld || p >= (res.data?.totalPages ?? 1)) break
        if (p >= MONTH_MAX_PAGES) { capped = true; break }
      }
      if (alive) { monthDone.current = monthRun; setMonth({ total, n, capped, m: start.getMonth() + 1 }); setRecounting(false) }
    }
    count().catch(() => { if (alive) { monthFocus.current = false; setMonth({ failed: true }); setRecounting(false) } })
    return () => { alive = false }
  }, [filter, monthRun])
  useEffect(() => {
    if (!monthFocus.current || !month || month.failed) return
    monthFocus.current = false
    stripRef.current?.focus()
  }, [month])
  const recount = (focusAfter = false) => {
    if (recounting) return
    monthFocus.current = focusAfter
    setRecounting(true)
    setMonthRun((n) => n + 1)
  }

  const retry = () => {
    if (retrying) return
    setRetrying(true)
    setError('') // 비웠다가 또 실패하면 다시 채움 → 화면 낭독기가 다시 읽음
    pendingFocus.current = true // 성공하면 목록으로, 또 실패하면 이 버튼으로 (버튼이 사라져 포커스를 잃지 않게)
    setReload((n) => n + 1)
    if (month?.failed) recount() // 합계도 실패해 있었을 때만 같이
  }

  const stale = loading && data != null // 다른 탭 · 쪽을 불러오는 중이라 지금 보이는 목록은 이전 것
  const shownFilter = data?.filter ?? filter
  const done = data?.content.filter((d) => FINISHED.includes(d.assignmentStatus)) ?? []
  const total = done.reduce((a, d) => a + (d.estimatedFare ?? 0), 0)
  const showStrip = shownFilter === 'COMPLETED' && data && data.content.length > 0
  const dim = `transition-opacity motion-reduce:transition-none ${stale ? 'opacity-60' : ''}`

  return (
    <>
      <PageHead
        tile={HEAD_TILE[filter]}
        icon={HEAD_STATUS[filter] ? <StatusIcon status={HEAD_STATUS[filter]} className="h-6 w-6 sm:h-7 sm:w-7" /> : <LineIcon d={DRIVER_ICON.history} />}
        group="기록"
        title={TITLE[filter]}
        count={data?.filter === filter ? num(data.totalElements) : null}
        desc={`${DESC[filter]}${filter === 'COMPLETED' && showStrip ? ' 이번 달 운송비 합계는 바로 아래에 있어요.' : ''}`}
        right={<Link to="/driver/settlements" className={`rounded text-[14px] font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 ${FOCUS}`}>정산 내역 보기</Link>}
      />

      {/* 합계 결과만 화면 낭독기에 한 번 (띠 전체를 aria-live 로 두지 않음) */}
      <p className="sr-only" role="status">
        {showStrip && month ? (month.failed ? '이번 달 합계를 불러오지 못했어요' : `이번 달 완료 ${month.n}건, 합계 ${won(month.total)}`) : ''}
      </p>

      {showStrip && (
        <div aria-busy={stale || undefined} className={`mb-4 grid gap-4 rounded-lg bg-slate-900 px-6 py-5 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${dim}`}>
          <div ref={stripRef} tabIndex={-1} className="rounded outline-none">
            <p className="text-[14px] font-semibold text-slate-300">{month?.m ?? new Date().getMonth() + 1}월 완료 운송비</p>
            <p className="mt-1 text-[30px] font-bold leading-tight tabular-nums tracking-tight">
              {!month || recounting ? <span className="text-[18px] font-semibold text-slate-400">계산 중…</span> : month.failed ? <span className="text-[18px] font-semibold text-slate-400">불러오지 못했어요</span> : won(month.total)}
            </p>
            {/* 아래 줄은 늘 그려 둠 → 계산 중 · 실패 · 결과 모두 띠 높이가 같음 */}
            <p className="mt-1 text-[13px] text-slate-400">
              {month?.failed ? (
                <button
                  type="button"
                  onClick={() => recount(true)}
                  aria-busy={recounting || undefined}
                  aria-disabled={recounting || undefined}
                  className={`-my-1.5 inline-flex items-center rounded py-1.5 font-semibold text-white underline decoration-slate-500 underline-offset-4 hover:decoration-white aria-busy:cursor-progress ${FOCUS} focus-visible:ring-offset-slate-900`}
                >
                  다시 계산
                </button>
              ) : month && !recounting ? (
                `${month.n}건 · 하차 완료 시각 기준${month.capped ? ' · 최근 100건까지만 셈' : ''}`
              ) : ' '}
            </p>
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
        <Alert live className="mx-5 mt-4 sm:mx-6">{error}</Alert>
        {(error || retrying) && (
          <div className="px-5 pb-4 pt-3 sm:px-6">
            <Button ref={retryRef} variant="outline" busy={retrying} onClick={retry}>다시 불러오기</Button>
          </div>
        )}
        {!data && !error && !retrying && <Loading />}
        {data && (
          <div
            ref={listRef}
            tabIndex={-1}
            role="region"
            aria-label={`${TITLE[shownFilter]} ${data.page}쪽`}
            aria-busy={stale || undefined}
            className={`scroll-mt-20 outline-none ${dim}`}
          >
            {data.content.length === 0 ? (
              <Empty
                bare
                art={shownFilter}
                title={EMPTY_TEXT[shownFilter][0]}
                desc={EMPTY_TEXT[shownFilter][1]}
                action={EMPTY_ACTION.has(shownFilter) && (
                  <Link to="/driver/open" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>요청 찾기</Link>
                )}
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.content.map((d) => (
                  <Row key={d.shipmentAssignmentId} d={d} opened={openId === d.shipmentAssignmentId} onToggle={() => setOpenId(openId === d.shipmentAssignmentId ? null : d.shipmentAssignmentId)} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      {data && (
        <div aria-busy={stale || undefined} className={dim}>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { pendingFocus.current = true; setParams({ filter, page: String(p) }) }} />
        </div>
      )}
    </>
  )
}

/*
 * 한 줄. 마우스는 줄 어디를 눌러도 펼침. 키보드 · 화면 낭독기는 금액 옆 화살표 버튼으로
 * (줄 전체를 role="button" 으로 두면 안의 경로 목록이 목록으로 읽히지 않아서)
 */
function Row({ d, opened, onToggle }) {
  const [day, time] = when(d.deliveredAt ?? d.endedAt ?? d.acceptedAt).split(' ')
  const panelId = `dispatch-${d.shipmentAssignmentId}`
  return (
    // 펼친 줄은 왼쪽에 3px 잉크 막대 (design.md 2.4 선택된 목록 줄) → 줄과 상세가 한 덩어리로 보이게
    <li className={`relative ${opened ? 'before:absolute before:inset-y-0 before:left-0 before:z-10 before:w-[3px] before:bg-indigo-700' : ''}`}>
      <div
        onClick={onToggle}
        className={`cursor-pointer px-5 py-4 transition-colors hover:bg-slate-50 motion-reduce:transition-none sm:grid sm:grid-cols-[110px_120px_minmax(0,1fr)_140px_20px] sm:items-center sm:gap-5 sm:px-6 ${opened ? 'bg-white' : ''}`}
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
        <p className={`mt-2 text-right text-[18px] font-bold tabular-nums sm:mt-0 ${ENDED_WITHOUT_RUN.includes(d.assignmentStatus) ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(d.estimatedFare)}</p>
        {/* 펼치기 버튼: sm 이상은 예전 화살표 그대로, 휴대폰은 숨어 있다가 키보드 포커스 때만 "상세 보기" 칩으로 보임 */}
        <button
          type="button"
          aria-expanded={opened}
          aria-controls={opened ? panelId : undefined}
          aria-label={`운송번호 ${d.shipmentId} ${opened ? '상세 접기' : '상세 보기'}`}
          onClick={(e) => { e.stopPropagation(); onToggle() }}
          className={`rounded text-slate-400 max-sm:sr-only max-sm:focus-visible:not-sr-only max-sm:focus-visible:mt-3 max-sm:focus-visible:inline-flex max-sm:focus-visible:h-11 max-sm:focus-visible:items-center max-sm:focus-visible:gap-1.5 max-sm:focus-visible:rounded-lg max-sm:focus-visible:px-3 max-sm:focus-visible:text-[14px] max-sm:focus-visible:font-semibold max-sm:focus-visible:text-slate-700 sm:grid sm:h-5 sm:w-5 sm:place-items-center ${FOCUS}`}
        >
          <svg viewBox="0 0 24 24" className={`h-5 w-5 transition-transform motion-reduce:transition-none ${opened ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          <span className="sm:hidden" aria-hidden="true">{opened ? '상세 접기' : '상세 보기'}</span>
        </button>
      </div>
      {opened && <Detail d={d} id={panelId} />}
    </li>
  )
}

// 하차까지 끝난 배차 · 운행 없이 끝난 배차 (assignmentStatus)
const FINISHED = ['DELIVERED', 'COMPLETED']
const ENDED_WITHOUT_RUN = ['CANCELLED', 'REJECTED']
// 진행 기록: 있는 단계만 시각과 함께. endedAt 은 끝난 이유에 따라 이름이 다름 (완료 확인 · 취소 · 거절)
const LOG = [['acceptedAt', '수락'], ['departedAt', '출발'], ['pickedUpAt', '상차'], ['deliveredAt', '하차'], ['endedAt', '종료']]
const END_LABEL = { COMPLETED: '완료 확인', CANCELLED: '취소', REJECTED: '거절' }

/** 펼친 상세 — 목록 응답(AssignmentResponse)에 들어 있는 값만 씀 */
function Detail({ d, id }) {
  const active = ![...FINISHED, ...ENDED_WITHOUT_RUN].includes(d.assignmentStatus)
  const cancelled = ENDED_WITHOUT_RUN.includes(d.assignmentStatus)
  const time = driveTime(d.distanceKm)
  return (
    // 펼칠 때 살짝 내려오며 나타남 (index.css .detail-in, 움직임 줄이기면 바로)
    <div id={id} className="detail-in border-t border-slate-200 bg-slate-100 px-5 pb-5 pt-4 sm:px-6">
      {/* 진행 기록 + 다음 행동 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="진행 기록">
          {LOG.filter(([k]) => d[k]).map(([k, label]) => (
            <li key={k} className="text-[14px]">
              <span className={`font-bold ${k === 'endedAt' && cancelled ? 'text-rose-700' : 'text-slate-900'}`}>{k === 'endedAt' ? END_LABEL[d.assignmentStatus] ?? label : label}</span>
              <span className="ml-1.5 font-medium tabular-nums text-slate-700">{when(d[k])}</span>
            </li>
          ))}
        </ol>
        {active && (
          <Link to="/driver/ongoing" className={`inline-flex h-10 items-center rounded-lg bg-indigo-700 px-4 text-[14px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
            진행 중 화면에서 처리하기
          </Link>
        )}
      </div>
      <dl className="mt-4 grid gap-x-10 gap-y-3 text-[15px] sm:grid-cols-2 xl:grid-cols-3">
        <Item label="상차 예정">{when(d.pickupAt)}</Item>
        <Item label="도착 기한">{when(d.deliveryDueAt)}</Item>
        <Item label="거리">{num(d.distanceKm, 'km')}{time && <span className="ml-1.5 font-medium text-slate-700">· {time}</span>}</Item>
        <Item label="화물"><span className="inline-flex flex-wrap items-center gap-2"><CargoTag type={d.cargoType} temperature={d.cargoTemperature} fragile={d.fragile} size="sm" /><span className="font-medium text-slate-700">{num(d.cargoWeightKg, 'kg')}</span></span></Item>
        <Item label="내 차량">{d.plateNumber ?? '-'}</Item>
        <Item label="받는 분">{d.deliveryContactName ?? '-'}{d.deliveryContactPhone && <span className="ml-1.5 font-medium tabular-nums text-slate-700">{d.deliveryContactPhone}</span>}</Item>
        <Item label="요청 사항" className="sm:col-span-2 xl:col-span-3">{d.notes || '-'}</Item>
      </dl>
      {/* P6-3 화주 완료 확인 뒤: 화주 평가 */}
      {d.assignmentStatus === 'COMPLETED' && <RatingBox id={d.shipmentAssignmentId} />}
      {/* 3차 C1: 내가 수락한 운송이면 화주를 신고할 수 있음 (수락 전 · 거절은 서버가 409) */}
      {d.acceptedAt && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <p className="text-[14px] text-slate-700">운송 중 문제가 있었나요? 관리자가 확인한 뒤 처리해요.</p>
          <ReportButton assignmentId={d.shipmentAssignmentId} targetName={d.companyName} />
        </div>
      )}
    </div>
  )
}

// 펼칠 때마다 새 함수가 되지 않게 배차 번호로 고정
function RatingBox({ id }) {
  const load = useCallback(() => getAssignmentRating(id), [id])
  const submit = useCallback((body) => rateShipper(id, body), [id])
  return <RatingPanel load={load} submit={submit} className="mt-4" />
}

function Item({ label, className = '', children }) {
  return (
    <div className={`grid grid-cols-[80px_minmax(0,1fr)] items-baseline gap-3 ${className}`}>
      <dt className="text-[14px] font-medium text-slate-600">{label}</dt>
      <dd className="break-words font-semibold text-slate-900">{children}</dd>
    </div>
  )
}

// 필터마다 빈 화면 문구 (그림은 Empty art={filter})
const EMPTY_TEXT = {
  ALL: ['내역이 없어요'],
  ACTIVE: ['진행 중인 운송이 없어요', '요청 찾기에서 맞는 공고에 지원해 보세요.'],
  COMPLETED: ['아직 완료한 운송이 없어요', '하차까지 끝낸 운송이 여기에 모여요.'],
  CANCELLED: ['취소된 운송이 없어요', '취소한 배차가 생기면 여기에 남아요.'],
}
// 다음 행동(요청 찾기)은 진행 중 · 전체가 비었을 때만. 완료 · 취소는 할 일이 하나로 정해지지 않아서 없음
const EMPTY_ACTION = new Set(['ALL', 'ACTIVE'])
