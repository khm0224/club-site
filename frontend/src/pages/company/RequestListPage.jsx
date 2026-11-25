import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { cancelRequest, getRequest, getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, Loading, Pagination } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import ShipmentTable from '../../components/company/ShipmentTable'
import { PeriodSegment, UnderlineTabs } from '../../components/company/OfficeFilters'
import { OfficeIcon } from '../../components/company/OfficeParts'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { isOverdue } from '../../components/company/shipmentRow'
import { SHIPMENT_STATUS, asPage, num, won } from '../../utils/format'

// 사이드바 운송 관리 메뉴에서 들어올 때 제목
const STATUS_TITLE = { REQUESTED: '배차 대기', ASSIGNED: '배차됨', PICKED_UP: '운송 중', DELIVERED: '하차 완료', COMPLETED: '완료 내역', CANCELLED: '취소 내역' }

const TABS = [
  { value: '', label: '전체' },
  ...['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED'].map((v) => ({ value: v, label: v === 'ASSIGNED' ? '배차됨' : SHIPMENT_STATUS[v].label })), // 수락 전(수락 대기)도 이 탭이라 "완료"로 읽히지 않게 (khm QA)
]

/*
 * 화주 요청 목록 — 3차 시안 화주홈목록 4번 (사무용 겉모양)
 * - 머리: 제목 + 건수, 오른쪽 [운송 요청하기]
 * - 상태 밑줄 탭 + 건수(getSummary). 보이는 줄에 상차 지난 배차 대기가 있으면 배차 대기 건수만 빨강
 * - 검색 한 칸(주소 · 요청 번호 · 기사 이름) · 상차일 기간(전체 · 오늘 · 내일 · 이번 주 · 이번 달)은 서버가 전체 목록에서 거름 (khm QA)
 *   쪽 · 건수도 검색 결과 기준. 검색어는 입력을 멈춘 뒤(0.4초)에 보냄. 이 건 이름(title)은 서버 검색 대상이 아님
 * - 줄은 "운송 한 줄"(ShipmentTable): 상차일 띠(최근 날 위) · 같은 묶음은 한 줄로 접음
 * - 취소 내역 탭은 상차일 띠가 모두 접힌 채 시작 (defaultCollapsed, 표 위 [모두 펼치기]). 불러온 목록의 탭(forStatus) 기준
 * - 목록에서 바로 (예전 목록과 같음): 배차 대기 [요청 취소](확인 후) · 하차 완료 [완료 확인] + "다시 요청" · 배차 완료 · 운송 중 · 완료 · 취소 [다시 요청]
 * - 목록/카드 전환은 없앰 (예전 ?view=card 주소는 그냥 무시)
 * - 이 화면은 자동 확인을 하지 않음 (홈만 1분마다)
 * 데이터: getMyRequests({ status, page, size: 10, keyword, from, to }) · getSummary() · cancelRequest(id) · getRequest(id) 그대로
 */
const PERIODS = [{ value: '', label: '전체 기간' }, { value: 'today', label: '오늘' }, { value: 'tomorrow', label: '내일' }, { value: 'week', label: '이번 주' }, { value: 'month', label: '이번 달' }]
const SIZE = 10
const DAY = 86400000

/** 상차 기간 [시작, 끝) — 이번 주는 월요일부터 */
function periodRange(p, now) {
  const n = new Date(now)
  const d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()
  if (p === 'today') return [d0, d0 + DAY]
  if (p === 'tomorrow') return [d0 + DAY, d0 + 2 * DAY]
  if (p === 'week') {
    const mon = d0 - ((n.getDay() + 6) % 7) * DAY
    return [mon, mon + 7 * DAY]
  }
  // 이번 달: 1일부터 다음 달 1일 전까지 (예전과 같음)
  if (p === 'month') return [new Date(n.getFullYear(), n.getMonth(), 1).getTime(), new Date(n.getFullYear(), n.getMonth() + 1, 1).getTime()]
  return null
}

/** 서버로 보내는 시각 (시간대 없는 yyyy-MM-ddTHH:mm:ss, 이 브라우저의 지금 시간대 기준) */
const toLocalIso = (ms) => {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export default function RequestListPage() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true) // 처음엔 Loading, 그 뒤엔 이전 목록을 흐리게 둔 채 불러옴
  const [listError, setListError] = useState('') // 목록 불러오기 실패 → 판 안 안내 + 다시 불러오기
  const [cancelError, setCancelError] = useState('') // 취소 · 다시 요청 실패 → 판 위 안내만 (목록은 그대로)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [keyword, setKeyword] = useState('') // q 를 0.4초 쉬고 서버에 보내는 값
  const [period, setPeriod] = useState('')
  const [reload, setReload] = useState(0)
  const [summary, setSummary] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [confirm, confirmDialog] = useConfirm()
  const { me, refreshCounts } = useLayoutMe() // refreshCounts: 틀(사이드바) 상태 건수 다시 불러오기
  const locked = me != null && (me.verificationStatus !== 'APPROVED' || needsReverify(me)) // 요청 버튼 잠긴 모양
  const headingRef = useRef(null)
  const focusRow = useRef(null) // 취소 뒤 다시 불러오면 포커스를 둘 줄 (누른 버튼이 사라짐)
  const [now, setNow] = useState(() => Date.now()) // "찾는 중 n시간째" · 상차 지남 (1분마다)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const t = setTimeout(() => setKeyword(q.trim()), 400)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    let alive = true
    getSummary().then((res) => alive && setSummary(res.data)).catch(() => {})
    return () => { alive = false }
  }, [reload])

  useEffect(() => {
    // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림. 흐림도 마지막 요청이 끝날 때만 풂
    let alive = true
    const fetchList = async () => {
      setLoading(true)
      try {
        const range = periodRange(period, Date.now())
        const res = await getMyRequests({
          status: status || undefined, page, size: SIZE,
          keyword: keyword || undefined,
          from: range ? toLocalIso(range[0]) : undefined,
          to: range ? toLocalIso(range[1]) : undefined,
        })
        // forStatus · forPage: 이 목록이 어느 탭 · 쪽 것인지 (다시 불러오는 동안 빈 화면 문구가 새 탭 것으로 바뀌지 않게)
        // forQuery: 표 key — 탭 · 쪽 · 검색 · 기간이 바뀐 새 목록이 오면 띠 · 묶음 접힘을 처음 모양(띠는 모두 펼침, 취소 내역은 모두 접힘 · 묶음 접힘)으로. 같은 조건 다시 불러오기(취소 뒤)는 그대로
        if (alive) { setData({ ...asPage(res.data), forStatus: status, forPage: page, forQuery: [status, page, keyword, period].join('|') }); setListError('') }
      } catch (err) {
        if (alive) setListError(errorMessage(err))
      } finally {
        if (alive) setLoading(false)
      }
    }
    fetchList()
    return () => { alive = false }
  }, [status, page, keyword, period, reload])

  // 취소한 뒤 새 목록이 그려지면: 그 줄(남아 있으면) 링크로, 사라졌으면 제목으로
  useEffect(() => {
    const id = focusRow.current
    if (id == null || !data) return
    focusRow.current = null
    ;(document.querySelector(`[data-row-link="${id}"]`) ?? headingRef.current)?.focus()
  }, [data])

  // 검색 · 기간은 서버가 이미 거른 목록
  const all = data?.content ?? []
  const rows = all
  const filtering = !!keyword || !!period
  const clearFilter = () => { setQ(''); setKeyword(''); setPeriod(''); if (page !== 1) go({ page: 1 }) }
  // 다른 탭 · 쪽을 불러오다 실패하면 이전 탭 목록은 숨김 (새 탭 이름 아래 다른 탭 줄이 보이지 않게)
  const fresh = !!data && data.forStatus === status && data.forPage === page
  const showList = !!data && (fresh || !listError)

  // 예전 ?view=card 같은 다른 주소 값은 옮기지 않음 (그냥 무시)
  const go = (next) => {
    setCancelError('')
    setParams(Object.fromEntries(Object.entries({ status, page, ...next }).filter(([, v]) => v !== '' && v !== 1)))
  }

  // 같은 조건으로 다시 요청 (상세의 "같은 조건으로 다시 요청"과 같은 길 — 날짜 · 받는 분은 요청 화면에서 채움)
  const onCopy = async (r) => {
    setBusyId(r.shipmentId)
    setCancelError('')
    try {
      const response = await getRequest(r.shipmentId)
      navigate('/company/requests/new', { state: { copy: response.data } })
    } catch (e) {
      setCancelError(errorMessage(e, '기존 요청을 불러오지 못했어요. 다시 시도해 주세요.'))
    } finally { setBusyId(null) }
  }
  // 배차 대기 요청 취소 (상세와 같은 확인 문구)
  const onCancel = async (r) => {
    const ok = await confirm({
      title: '이 요청을 취소할까요?',
      desc: '취소하면 기사님 목록에서 바로 사라지고, 되돌릴 수 없어요.',
      rows: [['요청번호', `#${r.shipmentId}`], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['운송비', won(r.estimatedFare)]],
      okLabel: '요청 취소', cancelLabel: '돌아가기', danger: true,
    })
    if (!ok) return
    setBusyId(r.shipmentId)
    setCancelError('')
    try {
      await cancelRequest(r.shipmentId)
      refreshCounts()
      focusRow.current = r.shipmentId
      setReload((n) => n + 1)
    } catch (err) {
      setCancelError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const overdueShown = rows.some((r) => isOverdue(r, now))
  const COUNT = { REQUESTED: summary?.requested, ASSIGNED: summary?.assigned, PICKED_UP: summary?.pickedUp, DELIVERED: summary?.delivered }
  const tabs = TABS.map((t) => (COUNT[t.value] != null ? { ...t, count: COUNT[t.value], bad: t.value === 'REQUESTED' && overdueShown } : t))
  const total = data?.totalElements ?? 0
  const start = data ? (data.page - 1) * SIZE + 1 : 0
  const end = data ? start + all.length - 1 : 0

  return (
    <>
      {confirmDialog}
      {/* 머리: 제목 + 건수 · 오른쪽 [운송 요청하기] */}
      <header className={`flex flex-wrap items-end justify-between gap-3 ${ENTER}`} style={enterDelay(0)}>
        <h1 ref={headingRef} tabIndex={-1} className={`flex items-baseline gap-3 rounded-md text-[24px] font-bold leading-8 text-gray-900 ${FOCUS}`}>
          {STATUS_TITLE[status] ?? '전체 요청'}
          {/* 건수: 줄 높이를 글자 높이로(leading-none). 제목 줄 높이(32px) 그대로 두어 건수가 들어올 때 제목이 위로 밀리지 않게 */}
          {data && <span className="text-[16px] font-semibold leading-none tabular-nums text-gray-600">{num(total)}건</span>}
        </h1>
        {/* 인증 전 · 본인인증만 풀림이면 사이드바와 같은 잠긴 모양 (회색 + 자물쇠). 가는 곳은 그대로 등록 화면 (거기서 인증 안내) */}
        <Link to="/company/requests/new" className={officeBtn(locked ? 'locked' : 'primary', 'lg')}>
          <OfficeIcon name={locked ? 'lock' : 'plus'} size={18} />운송 요청하기
        </Link>
      </header>
      <Alert className="mt-4">{cancelError}</Alert>

      <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
        <UnderlineTabs label="상태" items={tabs} value={status} onChange={(v) => go({ status: v, page: 1 })} idPrefix="req-tab" panelId="req-panel" />
      </div>

      {/* 탭 아래 전부가 지금 탭의 판 */}
      <div id="req-panel" role="tabpanel" aria-labelledby={`req-tab-${status || 'all'}`} aria-busy={loading}>
        {/* 검색 · 상차 기간 */}
        <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 ${ENTER}`} style={enterDelay(2)}>
          <label className="relative min-w-[300px] flex-[0_1_440px]">
            <span className="sr-only">요청 검색</span>
            <OfficeIcon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600" />
            <input
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); if (page !== 1) go({ page: 1 }) }}
              placeholder="주소 · 요청 번호 · 기사 이름"
              className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-11 pr-3.5 text-[15px] text-gray-900 shadow-[0_1px_2px_rgba(16,24,40,0.05)] outline-none transition-[border-color,box-shadow] duration-(--co-d1) ease-(--co-eio) placeholder:text-gray-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 motion-reduce:transition-none"
            />
          </label>
          <PeriodSegment label="상차일" value={period} onChange={(v) => { setPeriod(v); if (page !== 1) go({ page: 1 }) }} options={PERIODS} />
          {filtering && showList && (
            <p className="text-[14px] leading-5 text-gray-600">
              검색 결과 <b className="font-semibold tabular-nums text-gray-900">{num(data.totalElements)}</b>건
              <button type="button" onClick={clearFilter} className={`ml-2 inline-flex min-h-10 items-center rounded px-1 font-semibold text-gray-700 underline underline-offset-4 hover:text-gray-900 ${FOCUS}`}>지우기</button>
            </p>
          )}
          {/* 낭독기용: 늘 그려 두는 칸 */}
          <p className="sr-only" aria-live="polite">{filtering && showList ? `검색 결과 ${data.totalElements}건` : ''}</p>
        </div>

        <section aria-labelledby="req-list-h" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(3)}>
          <h2 id="req-list-h" className="sr-only">요청 목록</h2>
          {listError && (
            <div className="border-b border-gray-100 px-4 py-3">
              <Alert>
                <span className="flex flex-wrap items-center justify-between gap-3">
                  <span>{listError}</span>
                  <button type="button" aria-busy={loading || undefined} onClick={loading ? undefined : () => setReload((n) => n + 1)} className={officeBtn('outline')}>{loading ? '불러오는 중…' : '다시 불러오기'}</button>
                </span>
              </Alert>
            </div>
          )}

          {!data && !listError && <Loading />}
          {/* 다시 불러오는 동안: 이전 목록을 그대로 두고 흐리게만 */}
          {showList && (
            <div className={`transition-opacity duration-(--co-d2) motion-reduce:transition-none ${loading ? 'opacity-60' : ''}`}>
              {rows.length === 0 && !filtering && <Empty bare art={data.forStatus} title={EMPTY_TEXT[data.forStatus]?.[0] ?? '해당하는 요청이 없어요'} desc={EMPTY_TEXT[data.forStatus]?.[1]} />}
              {rows.length === 0 && filtering && (
                <Empty bare title="조건에 맞는 요청이 없어요" desc="검색어나 기간을 바꿔 보세요."
                  action={<button type="button" onClick={clearFilter} className={officeBtn('outline')}>검색 조건 지우기</button>} />
              )}
              {rows.length > 0 && <ShipmentTable key={data.forQuery} rows={rows} now={now} order="desc" busyId={busyId} onCancel={onCancel} onCopy={onCopy} defaultCollapsed={data.forStatus === 'CANCELLED'} />}
            </div>
          )}

          {/* 쪽: 왼쪽 "48건 중 1~10", 가운데 쪽 번호 (Pagination 은 그대로, 여기서 위 여백만 뺌) */}
          {showList && total > 0 && (
            <div className="grid grid-cols-1 items-center justify-items-center gap-2 px-4 py-3 sm:grid-cols-[1fr_auto_1fr] sm:justify-items-stretch sm:gap-3">
              <p className="text-[14px] leading-5 tabular-nums text-gray-600">{num(total)}건 중 {num(start)}~{num(end)}</p>
              <div className="[&>nav]:mt-0">
                <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => go({ page: p })} />
              </div>
              <span aria-hidden="true" className="hidden sm:block" />
            </div>
          )}
        </section>
      </div>
    </>
  )
}

// 상태 탭마다 빈 화면 문구 (그림은 Empty art={status})
const EMPTY_TEXT = {
  REQUESTED: ['배차를 기다리는 요청이 없어요', '새로 요청하면 여기서 기사님을 기다려요.'],
  ASSIGNED: ['배차된 요청이 없어요', '지원자를 선정하거나 바로 배차하면 여기로 와요. 기사님 수락 전이면 "수락 대기"로 보여요.'],
  PICKED_UP: ['지금 운송 중인 화물이 없어요', '상차가 끝난 운송이 여기에 모여요.'],
  DELIVERED: ['완료 확인을 기다리는 운송이 없어요', '하차가 끝난 운송이 여기에 모여요.'],
  COMPLETED: ['아직 완료된 운송이 없어요', '완료 확인까지 끝난 운송이 여기에 모여요.'],
  CANCELLED: ['취소된 요청이 없어요', '취소한 요청이 생기면 여기에 남아요.'],
}
