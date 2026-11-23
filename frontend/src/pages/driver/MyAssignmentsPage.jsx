import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getAssignmentRating, getMyAssignments, rateShipper } from '../../api/assignmentApi'
import RatingPanel from '../../components/common/RatingPanel'
import ReportButton from '../../components/report/ReportButton'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Loading, Plate } from '../../components/common/ui'
import { ASSIGNMENT_STATUS, asPage, cargoTypeLabel, dateTime, driveTime, fullDateTime, handlingLabels, num, perKm, toMs, won } from '../../utils/format'
import Pager from './open-list/Pager'
import { coldLabel, dayTime, placeOf } from './open-list/requestText'
import FilterBar from './trip-row/FilterBar'
import { SumBox, SumCell } from './trip-row/SumBox'
import TripButton from './trip-row/TripButton'
import MyTripsNav from './trip-row/MyTripsNav'
import TripHead from './trip-row/TripHead'
import { TripList, TripPanel } from './trip-row/TripPanel'
import TripRow from './trip-row/TripRow'
import { BTN_GO, BTN_PRIMARY } from './trip-row/tripStyle'
import { FoldIcon, Icon } from '../../components/common/consoleIcons'

// 완료 탭 = 기사 입장의 완료 (하차 완료 DELIVERED + 화주 완료 확인 COMPLETED, 서버 filter=COMPLETED)
const FILTERS = [
  { value: 'ALL', label: '전체' },
  { value: 'ACTIVE', label: '진행 중' },
  { value: 'COMPLETED', label: '완료' },
  { value: 'CANCELLED', label: '취소' },
]
const FILTER_VALUES = FILTERS.map((f) => f.value)

// 사이드바 기록 메뉴와 같은 이름
const TITLE = { ALL: '전체 내역', ACTIVE: '진행 중 내역', COMPLETED: '완료 내역', CANCELLED: '취소 내역' }
const DESC = { ALL: '지금까지 맡은 운송이에요. [자세히] 를 누르면 진행 기록이 보여요.', ACTIVE: '수락하고 아직 하차 전인 운송이에요.', COMPLETED: '하차까지 끝낸 운송이에요.', CANCELLED: '취소된 운송이에요.' }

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
 * 모양: 기사 "운송 줄" (trip-row, 시안 "Claude outputs/3차_계획서/시안/기사_내운송_통일.html")
 * 한 줄 = [상] → [하] 시도 시군구 / 하차(또는 취소 · 상차) 시각 · km / 상태 네모 · 화주 · 운송번호 / 운송비 · km당 / [자세히 ⌄]
 * 줄을 누르면 그 자리에서 펼쳐 상세(진행 기록 · 받는 분 · 화물 · 차량 · 요청 사항)를 보여 줌 — 목록 응답에 다 있어서 추가 호출 없음
 *   키보드 · 화면 낭독기는 [자세히 ⌄ / 접기 ⌃] 버튼(aria-expanded · aria-controls)으로 펼침. 모든 폭에서 늘 보임
 *   응답에 정산 상태가 없어서 금액 아래는 km당만
 * 완료 탭에서는 이번 달(하차 완료 시각 기준) 합계 + 이 페이지 합계를 노란 합계 상자로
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
  const dim = stale ? 'opacity-60' : '' // 바로 흐리게 (움직임 없음, 작은모양_통일 규칙 4)

  return (
    <div className="break-keep">
      <MyTripsNav />
      <TripHead
        title={TITLE[filter]}
        count={data?.filter === filter ? num(data.totalElements) : null}
        desc={`${DESC[filter]}${filter === 'COMPLETED' && showStrip ? ' 이번 달 운송비 합계는 바로 아래에 있어요.' : ''}`}
        right={<Link to="/driver/settlements" className={BTN_GO}>정산 내역 보기<Icon name="right" size={16} /></Link>}
      />

      {/* 합계 결과만 화면 낭독기에 한 번 (상자 전체를 aria-live 로 두지 않음) */}
      <p className="sr-only" role="status">
        {showStrip && month ? (month.failed ? '이번 달 합계를 불러오지 못했어요' : `이번 달 완료 ${month.n}건, 합계 ${won(month.total)}`) : ''}
      </p>

      {showStrip && (
        <SumBox label="완료 운송비 합계" busy={stale} className={`mt-3 sm:mt-4 ${dim}`}>
          <SumCell
            cellRef={stripRef}
            label={`${month?.m ?? new Date().getMonth() + 1}월 완료 운송비`}
            value={!month || recounting ? <span className={SUM_WAIT}>계산 중…</span> : month.failed ? <span className={SUM_WAIT}>불러오지 못했어요</span> : won(month.total)}
            note={month && !month.failed && !recounting ? `${month.n}건 · 하차 완료 시각 기준${month.capped ? ' · 최근 100건까지만 셈' : ''}` : null}
            action={month?.failed && <TripButton busy={recounting} onClick={() => recount(true)}>다시 계산</TripButton>}
          />
          <SumCell label={`이 페이지 ${done.length}건`} value={won(total)} />
        </SumBox>
      )}

      {/* 상태 거르기는 휴대폰 · 태블릿에서만 (PC는 사이드바 기록 메뉴가 같은 역할) */}
      <FilterBar kind="tab" label="상태" options={FILTERS} value={filter} onChange={(v) => setParams({ filter: v })} className="mt-3 sm:mt-4 lg:hidden" />

      <Alert live tone="console" className="mt-4">{error}</Alert>
      {(error || retrying) && (
        <div className="mt-3">
          <TripButton ref={retryRef} busy={retrying} onClick={retry}>다시 불러오기</TripButton>
        </div>
      )}
      {!data && !error && !retrying && <Loading tone="console" />}
      {data && (
        <TripPanel
          ref={listRef}
          tabIndex={-1}
          role="region"
          aria-label={`${TITLE[shownFilter]} ${data.page}쪽`}
          aria-busy={stale || undefined}
          left="경로 · 날짜 · 상태"
          right="금액"
          className={`mt-3 sm:mt-4 ${dim}`}
        >
          {data.content.length === 0 ? (
            <Empty
              tone="console"
              bare
              art={shownFilter}
              title={EMPTY_TEXT[shownFilter][0]}
              desc={EMPTY_TEXT[shownFilter][1]}
              action={EMPTY_ACTION.has(shownFilter) && <Link to="/driver/open" className={BTN_PRIMARY}>요청 찾기</Link>}
            />
          ) : (
            <TripList>
              {data.content.map((d, i) => (
                <Row key={d.shipmentAssignmentId} d={d} striped={i % 2 === 1} opened={openId === d.shipmentAssignmentId} onToggle={() => setOpenId(openId === d.shipmentAssignmentId ? null : d.shipmentAssignmentId)} />
              ))}
            </TripList>
          )}
          <Pager page={data.page} totalPages={data.totalPages} onChange={(p) => { pendingFocus.current = true; setParams({ filter, page: String(p) }) }} />
        </TripPanel>
      )}
    </div>
  )
}

const SUM_WAIT = 'text-[18px] font-bold leading-7 text-neutral-600'

// 하차까지 끝난 배차 · 운행 없이 끝난 배차 (assignmentStatus)
const FINISHED = ['DELIVERED', 'COMPLETED']
const ENDED_WITHOUT_RUN = ['CANCELLED', 'REJECTED']
// 상태 색: 수락 대기 · 배차 확정 · 출발 · 상차 완료 = 진행(파랑), 하차 완료 · 완료 = 끝남(초록), 거절 · 취소 = 안 함(회색)
const TONE_OF = { PENDING: 'go', ACCEPTED: 'go', DEPARTED: 'go', PICKED_UP: 'go', DELIVERED: 'done', COMPLETED: 'done', REJECTED: 'off', CANCELLED: 'off' }

// 시각 줄의 "언제": 올해 것은 "11.12 (목) 15:03" (오늘 · 내일은 낱말), 다른 해 것은 "2025.11.09 14:02"
const dayWhen = (s) => {
  const t = toMs(s)
  if (t == null) return null
  return new Date(t).getFullYear() !== new Date().getFullYear() ? fullDateTime(s) : dayTime(s)
}

/*
 * 한 줄. 마우스는 줄 어디를 눌러도 펼침. 키보드 · 화면 낭독기는 [자세히 ⌄] 버튼(aria-expanded)으로
 * (줄 전체를 role="button" 으로 두면 안의 경로가 버튼 이름으로만 읽혀서)
 * 휴대폰(640px 미만): [자세히] 버튼은 상태 줄 오른쪽 (버튼 하나, TripRow actionsInMeta 로 배치만 바꿈)
 * 시각 줄: 끝난 운송 = 하차 시각, 취소 · 거절 = 끝난 시각, 그 밖(진행 중) = 상차 시각 + 거리 (+ 640px 이상 운행 시간)
 */
function Row({ d, striped, opened, onToggle }) {
  const panelId = `dispatch-${d.shipmentAssignmentId}`
  const finished = FINISHED.includes(d.assignmentStatus)
  const ended = ENDED_WITHOUT_RUN.includes(d.assignmentStatus)
  const at = finished ? d.deliveredAt ?? d.endedAt : ended ? d.endedAt ?? d.acceptedAt : d.pickupAt
  const word = finished ? '하차' : ended ? (d.assignmentStatus === 'REJECTED' ? '거절' : '취소') : '상차'
  const unit = perKm(d.estimatedFare, d.distanceKm)
  const drive = ended ? null : driveTime(d.distanceKm)
  const whenText = [at ? `${dayWhen(at)} ${word}` : null, d.distanceKm != null ? num(d.distanceKm, 'km') : null].filter(Boolean).join(' · ')
  return (
    // 펼친 줄은 왼쪽에 6px 먹색 막대 (요청 찾기에서 고른 줄과 같음) → 줄과 상세가 한 덩어리로 보이게
    <li className={`relative ${opened ? 'before:absolute before:inset-y-0 before:left-0 before:z-10 before:w-1.5 before:bg-neutral-900' : ''}`}>
      <TripRow
        striped={striped}
        onRowClick={onToggle}
        route={{ from: placeOf(d.pickupSido, d.pickupSigungu, d.pickupAddress), to: placeOf(d.deliverySido, d.deliverySigungu, d.deliveryAddress) }}
        when={<>{whenText || '-'}{drive && <span className="hidden sm:inline"> · {drive}</span>}</>}
        status={{ tone: TONE_OF[d.assignmentStatus] ?? 'off', label: ASSIGNMENT_STATUS[d.assignmentStatus]?.label ?? d.assignmentStatus }}
        meta={[d.companyName ?? '화주', `운송번호 ${d.shipmentId}`]}
        amount={d.estimatedFare}
        amountSub={ended ? '운행 안 함' : unit ? `km당 ${num(unit)}원` : null}
        dim={ended}
        actionsInMeta
        actions={(
          <TripButton
            aria-expanded={opened}
            aria-controls={opened ? panelId : undefined}
            aria-label={`운송번호 ${d.shipmentId} ${opened ? '상세 접기' : '상세 보기'}`}
            onClick={onToggle}
          >
            {opened ? '접기' : '자세히'}<FoldIcon open={opened} />
          </TripButton>
        )}
      >
        {opened && <Detail d={d} id={panelId} striped={striped} />}
      </TripRow>
    </li>
  )
}

// 진행 기록: 있는 단계만 시각과 함께. endedAt 은 끝난 이유에 따라 이름이 다름 (완료 확인 · 취소 · 거절)
const LOG = [['acceptedAt', '수락'], ['departedAt', '출발'], ['pickedUpAt', '상차'], ['deliveredAt', '하차'], ['endedAt', '종료']]
const END_LABEL = { COMPLETED: '완료 확인', CANCELLED: '취소', REJECTED: '거절' }

/** 펼친 상세 — 목록 응답(AssignmentResponse)에 들어 있는 값만 씀. 줄무늬 줄 위에서는 흰 칸, 흰 줄 위에서는 옅은 회색 칸 */
function Detail({ d, id, striped }) {
  const active = ![...FINISHED, ...ENDED_WITHOUT_RUN].includes(d.assignmentStatus)
  const cancelled = ENDED_WITHOUT_RUN.includes(d.assignmentStatus)
  const time = driveTime(d.distanceKm)
  const cargo = [d.cargoType ? cargoTypeLabel(d.cargoType) : null, coldLabel(d), ...handlingLabels(d), d.cargoWeightKg ? num(d.cargoWeightKg, 'kg') : null].filter(Boolean).join(' · ') || '-'
  const steps = LOG.filter(([k]) => d[k])
  return (
    // 펼치면 바로 나타남 (움직임 없음, 작은모양_통일 규칙 4). 안을 눌러도 줄이 접히지 않게
    <div id={id} onClick={(e) => e.stopPropagation()} className={`mt-4 cursor-auto rounded-none border border-neutral-300 p-4 ${striped ? 'bg-white' : 'bg-neutral-100'}`}>
      {/* 진행 기록 + 다음 행동 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap items-center gap-y-1.5 text-[16px] font-bold leading-6 tabular-nums text-neutral-700" aria-label="진행 기록">
          {steps.map(([k, label], i) => (
            <li key={k} className="flex items-center">
              {i > 0 && <span aria-hidden="true" className="mx-2.5 font-black text-neutral-400">→</span>}
              <span className={`mr-1.5 font-black ${k === 'endedAt' && cancelled ? 'text-red-700' : 'text-neutral-900'}`}>{k === 'endedAt' ? END_LABEL[d.assignmentStatus] ?? label : label}</span>
              {when(d[k])}
            </li>
          ))}
        </ol>
        {active && <Link to="/driver/ongoing" className={BTN_PRIMARY}>진행 중 화면에서 처리하기</Link>}
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        <Item label="상차 예정">{when(d.pickupAt)}</Item>
        <Item label="도착 기한">{when(d.deliveryDueAt)}</Item>
        <Item label="거리">{num(d.distanceKm, 'km')}{time && <span className="ml-1.5 font-bold text-neutral-700">· {time}</span>}</Item>
        <Item label="화물">{cargo}</Item>
        <Item label="내 차량">{d.plateNumber ? <Plate tone="console" number={d.plateNumber} /> : '-'}</Item>
        <Item label="받는 분">{d.deliveryContactName ?? '-'}{d.deliveryContactPhone && <span className="ml-1.5 font-bold tabular-nums text-neutral-700">{d.deliveryContactPhone}</span>}</Item>
        <Item label="요청 사항" className="sm:col-span-2 lg:col-span-3">{d.notes || '-'}</Item>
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
  return <RatingPanel tone="console" load={load} submit={submit} className="mt-4" />
}

function Item({ label, className = '', children }) {
  return (
    <div className={`grid min-h-8 grid-cols-[84px_minmax(0,1fr)] items-center gap-2 ${className}`}>
      <dt className="text-[15px] font-bold leading-6 text-neutral-600">{label}</dt>
      <dd className="break-words text-[16px] font-extrabold leading-6 tabular-nums text-neutral-900">{children}</dd>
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
