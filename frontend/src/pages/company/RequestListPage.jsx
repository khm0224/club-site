import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { cancelRequest, getRequest, getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, Loading, Pagination, StatusIcon, Tabs } from '../../components/common/ui'
import { ShipmentCard, ShipmentTable } from '../../components/company/ShipmentViews'
import { useConfirm } from '../../components/common/useConfirm'
import ViewSwitch from '../../components/common/ViewSwitch'
import { SHIPMENT_STATUS, STATUS_COLOR, asPage, num, shipmentIcon, won } from '../../utils/format'

// 사이드바 운송 관리 메뉴에서 들어올 때 제목
const STATUS_TITLE = { REQUESTED: '배차 대기', ASSIGNED: '배차됨', PICKED_UP: '운송 중', DELIVERED: '하차 완료', COMPLETED: '완료 내역', CANCELLED: '취소 내역' }

// 머리 아이콘 타일 색 + 한 줄 설명
const HEAD = {
  REQUESTED: { tile: 'bg-amber-100 text-amber-700', desc: '기사님 수락을 기다리는 요청이에요. 이 단계에선 취소할 수 있어요.' },
  ASSIGNED: { tile: 'bg-indigo-100 text-indigo-700', desc: '기사님이 정해졌어요. 상세에서 연락처를 볼 수 있어요.' },
  PICKED_UP: { tile: 'bg-sky-100 text-sky-700', desc: '지금 짐을 싣고 이동 중인 운송이에요.' },
  DELIVERED: { tile: 'bg-teal-100 text-teal-700', desc: '하차가 끝났어요. 확인하면 운송이 완료돼요.' },
  COMPLETED: { tile: 'bg-emerald-100 text-emerald-700', desc: '완료 확인까지 끝난 운송이에요.' },
  CANCELLED: { tile: 'bg-slate-200 text-slate-600', desc: '취소한 요청이에요.' },
}

const TABS = [
  { value: '', label: '전체' },
  ...['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED'].map((v) => ({
    value: v,
    label: v === 'ASSIGNED' ? '배차됨' : SHIPMENT_STATUS[v].label, // 수락 전(수락 대기)도 이 탭에 있어서 "완료"로 읽히지 않게
    // 색은 고른 탭에만 (나머지는 회색 아이콘). 아이콘 키는 상태 표의 icon (PICKED_UP = 트럭)
    icon: (on) => <StatusIcon status={shipmentIcon(v)} className={`h-4 w-4 ${on ? STATUS_COLOR[shipmentIcon(v)] : 'text-slate-400'}`} />,
  })),
]

/*
 * 화주 요청 목록 — 화주가 궁금한 순서(어느 단계 · 언제 도착 · 누가 오나 · 얼마)대로 (components/company/ShipmentViews)
 * - 보기 2가지: [목록 | 카드] 전환 (?view=card · 브라우저에 마지막 선택 기억). 화주는 사무실 PC에서 여러 건을 훑으니 목록이 기본
 * - 줄마다 진행 막대(요청 → 배차 → 운송 → 완료), 배차 전이면 "찾는 중 · n분째", 상차가 다가왔는데 배차 전이면 빨간 안내
 * - 목록에서 바로: [다시 요청](같은 경로 · 화물 · 차량을 요청 화면에 채움) · 배차 대기는 [취소](확인 후)
 * - 탭 옆 숫자 = getSummary() (배차 대기 · 배차 완료 · 운송 중 · 이번 달 완료)
 * - 탭 + 목록을 흰 판 하나에 묶음: 탭은 그 판의 머리 (떠 있는 탭 줄 없음)
 * - 검색(주소 · 요청번호 · 기사 이름) · 상차 기간(오늘 · 이번 주 · 이번 달)은 서버가 전체 목록에서 거름 (쪽 · 건수도 검색 결과 기준)
 *   검색어는 입력을 멈춘 뒤(0.4초)에 보냄
 * 데이터: getMyRequests({ status, page, size: 10, keyword, from, to }) · getSummary() · cancelRequest(id) 그대로
 */
const PERIODS = [{ value: '', label: '전체 기간' }, { value: 'today', label: '오늘' }, { value: 'week', label: '이번 주' }, { value: 'month', label: '이번 달' }]

/** 서버로 보내는 시각 (시간대 없는 yyyy-MM-ddTHH:mm:ss, 이 브라우저의 지금 시간대 기준) */
const toLocalIso = (ms) => {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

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
  const [loading, setLoading] = useState(true) // 처음엔 Loading, 그 뒤엔 이전 목록을 흐리게 둔 채 불러옴
  const [listError, setListError] = useState('') // 목록 불러오기 실패 → 판 안 안내 + 다시 불러오기
  const [cancelError, setCancelError] = useState('') // 취소 실패 → 판 위 안내만 (목록은 그대로)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [keyword, setKeyword] = useState('') // q 를 0.4초 쉬고 서버에 보내는 값
  const [period, setPeriod] = useState('')
  const [reload, setReload] = useState(0)
  const [summary, setSummary] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [confirm, confirmDialog] = useConfirm()
  const view = readView(params)
  const [now, setNow] = useState(() => Date.now()) // "찾는 중 n분째" · 상차 임박 (1분마다)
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
    // (버려진 요청은 loading 을 건드리지 않으니 중간에 깜빡이지 않음)
    let alive = true
    const fetchList = async () => {
      setLoading(true)
      try {
        const range = periodRange(period)
        const res = await getMyRequests({
          status: status || undefined, page, size: 10,
          keyword: keyword || undefined,
          from: range ? toLocalIso(range[0]) : undefined,
          to: range ? toLocalIso(range[1]) : undefined,
        })
        // forStatus · forPage: 이 목록이 어느 탭 · 쪽 것인지 (다시 불러오는 동안 빈 화면 문구가 새 탭 것으로 바뀌지 않게)
        if (alive) { setData({ ...asPage(res.data), forStatus: status, forPage: page }); setListError('') }
      } catch (err) {
        if (alive) setListError(errorMessage(err))
      } finally {
        if (alive) setLoading(false)
      }
    }
    fetchList()
    return () => { alive = false }
  }, [status, page, keyword, period, reload])

  // 검색 · 기간은 서버가 이미 거른 목록
  const rows = data?.content ?? []
  const filtering = !!keyword || !!period
  const clearFilter = () => { setQ(''); setKeyword(''); setPeriod(''); if (page !== 1) go({ page: 1 }) }
  // 다른 탭 · 쪽을 불러오다 실패하면 이전 탭 목록은 숨김 (새 탭 이름 아래 다른 탭 줄이 보이지 않게)
  const fresh = !!data && data.forStatus === status && data.forPage === page
  const showList = !!data && (fresh || !listError)

  const go = (next) => {
    setCancelError('')
    setParams(Object.fromEntries(Object.entries({ status, page, view: view === 'card' ? 'card' : '', ...next }).filter(([, v]) => v !== '' && v !== 1)))
  }
  const changeView = (v) => {
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* 저장 못 해도 주소로 기억 */ }
    go({ view: v === 'card' ? 'card' : '' })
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
      setReload((n) => n + 1)
    } catch (err) {
      setCancelError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }
  const COUNT = { REQUESTED: summary?.requested, ASSIGNED: summary?.assigned, PICKED_UP: summary?.pickedUp, DELIVERED: summary?.delivered }
  const tabs = TABS.map((t) => (COUNT[t.value] != null ? { ...t, count: COUNT[t.value] } : t))

  return (
    <>
      {confirmDialog}
      {/* 머리: 위치(운송 관리 /) + 상태 아이콘 타일 + 제목 · 건수 + 한 줄 설명 */}
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${HEAD[status]?.tile ?? 'bg-slate-900 text-white'}`} aria-hidden="true">
            {status
              ? <StatusIcon status={shipmentIcon(status)} className="h-7 w-7" animate />
              : <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01" /></svg>}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-slate-500">운송 관리</p>
            <h1 className="mt-0.5 flex items-center gap-2.5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-slate-900">
              {STATUS_TITLE[status] ?? '전체 요청'}
              {data && (
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-white px-2 text-[15px] font-bold leading-none tabular-nums text-slate-700 ring-1 ring-slate-200">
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
      <Alert className="mb-4">{cancelError}</Alert>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* 판 머리: 상태 탭 */}
        <Tabs label="상태" items={tabs} value={status} onChange={(v) => go({ status: v, page: 1 })} inCard idPrefix="req-tab" panelId="req-panel" />

        {/* 탭 아래 전부가 지금 탭의 판 (탭 줄은 판 밖) */}
        <div id="req-panel" role="tabpanel" aria-labelledby={`req-tab-${status || 'all'}`} aria-busy={loading}>
        {/* 검색 · 상차 기간 */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-6">
          <label className="relative min-w-[220px] flex-1 sm:max-w-[360px]">
            <span className="sr-only">요청 검색</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"><path d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" /></svg>
            <input
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); if (page !== 1) go({ page: 1 }) }}
              placeholder="주소 · 요청번호 · 기사 이름"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-[14px] outline-none placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600"
            />
          </label>
          <div role="radiogroup" aria-label="상차 기간" className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {PERIODS.map((o) => {
              const on = o.value === period
              return (
                <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => { setPeriod(o.value); if (page !== 1) go({ page: 1 }) }}
                  className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-900'}`}>
                  {o.label}
                </button>
              )
            })}
          </div>
          <span className="ml-auto"><ViewSwitch value={view} onChange={changeView} order={['list', 'card']} /></span>
          {filtering && showList && (
            <p className="text-[13px] text-slate-500">
              검색 결과 <b className="font-semibold tabular-nums text-slate-800">{num(data.totalElements)}</b>건
              <button type="button" onClick={clearFilter} className={`ml-2 rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950 ${FOCUS}`}>지우기</button>
            </p>
          )}
          {/* 낭독기용: 늘 그려 두는 칸 (sr-only 는 absolute 라 줄 배치 간격에 끼지 않음) */}
          <p className="sr-only" aria-live="polite">{filtering && showList ? `검색 결과 ${data.totalElements}건` : ''}</p>
        </div>

        {listError && (
          <div className="border-b border-slate-100 px-4 py-3 sm:px-6">
            <Alert>
              <span className="flex flex-wrap items-center justify-between gap-3">
                <span>{listError}</span>
                <Button variant="outline" busy={loading} onClick={() => setReload((n) => n + 1)}>{loading ? '불러오는 중…' : '다시 불러오기'}</Button>
              </span>
            </Alert>
          </div>
        )}

        {!data && !listError && <Loading />}
        {/* 다시 불러오는 동안: 이전 목록을 그대로 두고 흐리게만 */}
        {showList && (
        <div className={`transition-opacity motion-reduce:transition-none ${loading ? 'opacity-60' : ''}`}>
        {rows.length === 0 && !filtering && <Empty bare art={data.forStatus} title={EMPTY_TEXT[data.forStatus]?.[0] ?? '해당하는 요청이 없어요'} desc={EMPTY_TEXT[data.forStatus]?.[1]} />}
        {rows.length === 0 && filtering && (
          <Empty bare title="조건에 맞는 요청이 없어요" desc="검색어나 기간을 바꿔 보세요."
            action={<button type="button" onClick={clearFilter} className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>검색 조건 지우기</button>} />
        )}
        {rows.length > 0 && (view === 'card' ? (
          <ul className="grid gap-4 bg-slate-50/60 p-4 md:grid-cols-2 sm:p-5 2xl:grid-cols-3">
            {rows.map((r) => (
              <li key={r.shipmentId}><ShipmentCard r={r} now={now} onCopy={onCopy} onCancel={onCancel} busy={busyId === r.shipmentId} /></li>
            ))}
          </ul>
        ) : (
          <ShipmentTable rows={rows} now={now} onCopy={onCopy} onCancel={onCancel} busyId={busyId} onOpen={(r) => navigate(`/company/requests/${r.shipmentId}`)} />
        ))}
        </div>
        )}
        </div>
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => go({ page: p })} />}
    </>
  )
}

// 보기 방식: 주소(?view=card)가 먼저, 없으면 이 브라우저에서 마지막으로 고른 것, 그것도 없으면 목록
const VIEW_KEY = 'company.requests.view'
const readView = (params) => {
  const q = params.get('view')
  if (q === 'card') return 'card'
  try { return localStorage.getItem(VIEW_KEY) === 'card' ? 'card' : 'list' } catch { return 'list' }
}

// 상태 탭마다 빈 화면 문구 (그림은 Empty art={status})
const EMPTY_TEXT = {
  REQUESTED: ['배차를 기다리는 요청이 없어요', '새로 요청하면 여기서 기사님을 기다려요.'],
  ASSIGNED: ['배차 완료된 요청이 없어요', '기사님이 수락하면 여기로 와요.'],
  PICKED_UP: ['지금 운송 중인 화물이 없어요', '상차가 끝나면 여기서 위치를 볼 수 있어요.'],
  DELIVERED: ['완료 확인을 기다리는 운송이 없어요', '하차가 끝난 운송이 여기에 모여요.'],
  COMPLETED: ['아직 완료된 운송이 없어요', '완료 확인까지 끝난 운송이 여기에 모여요.'],
  CANCELLED: ['취소된 요청이 없어요', '취소한 요청이 생기면 여기에 남아요.'],
}
