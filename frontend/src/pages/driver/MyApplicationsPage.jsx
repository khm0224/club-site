import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getMyApplications, withdrawApplication } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, Segment, buttonClass } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { APPLICATION_STATUS, asPage, dateTime, elapsedText, toMs, won } from '../../utils/format'

/*
 * 기사: 내 지원 (P3-3) — 공고에 낸 지원서와 화주의 검토 결과
 * 위: 상태 Segment (전체 · 검토 중 · 선정 · 거절 · 철회), 고른 값은 주소 ?status= 로 기억 (쪽은 ?page=)
 * 한 줄 = 경로(시도 시군구 → 시도 시군구) · 상차 시각 / 운송비 / 상태(작은 점 + 글자, 알약 없음) · "○분 전 지원" / [지원 철회] [공고 보기]
 *   지원 철회는 검토 중(PENDING)만, 확인 판을 거침. 공고 보기 = /driver/open/{shipmentId} (마감이면 상세가 마감 안내를 보여 줌)
 *   거절 사유는 아직 서버 응답에 없음 (P3-4)
 * 데이터: getMyApplications({ status?, page, size: 10 }) / withdrawApplication(shipmentApplicationId)
 *   상태 · 쪽을 바꾸는 동안 이전 목록 · 쪽 이동은 흐리게 남겨 둠(aria-busy). 쪽 이동 · 철회 뒤 새 목록이 오면 목록으로 포커스
 */
const PAGE_SIZE = 10
const FILTERS = [
  { value: '', label: '전체' },
  { value: 'PENDING', label: '검토 중' },
  { value: 'SELECTED', label: '선정' },
  { value: 'REJECTED', label: '거절' },
  { value: 'WITHDRAWN', label: '철회' },
]
const FILTER_VALUES = FILTERS.map((f) => f.value)
// 주소의 status · page 가 이상하면 기본값으로
const cleanStatus = (v) => (v != null && FILTER_VALUES.includes(v) ? v : '')
const cleanPage = (v) => (v != null && /^\d+$/.test(v) && Number(v) >= 1 ? Number(v) : 1)

// 빈 화면: [제목, 설명, 그림(EmptyArt 상태 코드), 요청 찾기 버튼]
const EMPTY = {
  '': ['아직 지원한 공고가 없어요', '요청 찾기에서 맞는 공고에 지원해 보세요.', undefined, true],
  PENDING: ['검토 중인 지원이 없어요', '지원하면 화주가 검토하는 동안 여기에 있어요.', 'REQUESTED', true],
  SELECTED: ['선정된 지원이 없어요', '화주가 기사님을 고르면 여기에 모여요.', 'ASSIGNED', false],
  REJECTED: ['거절된 지원이 없어요', '화주가 다른 기사님을 고르면 여기에 남아요.', 'CANCELLED', false],
  WITHDRAWN: ['철회한 지원이 없어요', '검토 중에 철회한 지원이 여기에 남아요.', 'CANCELLED', false],
}

export default function MyApplicationsPage() {
  const [params, setParams] = useSearchParams()
  const rawStatus = params.get('status')
  const rawPage = params.get('page')
  const status = cleanStatus(rawStatus)
  const page = cleanPage(rawPage)
  const urlBad = (rawStatus != null && rawStatus !== status) || (rawPage != null && rawPage !== String(page))
  const go = (s, p = 1) => setParams({ ...(s ? { status: s } : {}), ...(p > 1 ? { page: String(p) } : {}) })

  // 이상한 주소는 고친 값으로 바꿔 둠 (뒤로 가기 기록은 남기지 않음)
  useEffect(() => {
    if (urlBad) setParams({ ...(status ? { status } : {}), ...(page > 1 ? { page: String(page) } : {}) }, { replace: true })
  }, [urlBad, status, page, setParams])

  const [data, setData] = useState(null) // 마지막으로 받은 목록 + 어느 상태 · 쪽 것인지
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('') // 목록 불러오기 실패 → 안내 + 다시 불러오기
  const [actionError, setActionError] = useState('') // 철회 실패
  const [notice, setNotice] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [reload, setReload] = useState(0)
  const [busyId, setBusyId] = useState(null)
  const [now, setNow] = useState(() => Date.now()) // "○분 전 지원" (1분마다)
  const [confirm, confirmDialog] = useConfirm()
  const listRef = useRef(null)
  const retryRef = useRef(null)
  const pendingFocus = useRef(false) // 쪽 이동 · 철회 뒤 새 목록이 오면 목록으로 포커스 · 스크롤
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    let alive = true // 상태 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림
    const fetchList = async () => {
      setLoading(true)
      try {
        const res = await getMyApplications({ status: status || undefined, page, size: PAGE_SIZE })
        if (alive) { setData({ ...asPage(res.data), status }); setError('') }
      } catch (err) {
        if (alive) setError(errorMessage(err))
      } finally {
        if (alive) { setLoading(false); setRetrying(false) }
      }
    }
    fetchList()
    return () => { alive = false }
  }, [status, page, reload])

  // 철회로 마지막 쪽이 비면 한 쪽 앞으로
  useEffect(() => {
    if (data && !loading && data.content.length === 0 && page > 1 && data.totalPages >= 1 && page > data.totalPages) {
      setParams({ ...(status ? { status } : {}), ...(data.totalPages > 1 ? { page: String(data.totalPages) } : {}) }, { replace: true })
    }
  }, [data, loading, page, status, setParams])

  // 새 목록이 오면 목록 머리로 스크롤(움직임 줄이기면 바로) + 포커스. 실패하면 다시 불러오기 버튼으로
  useEffect(() => {
    if (!pendingFocus.current || loading || retrying) return
    pendingFocus.current = false
    if (error) { retryRef.current?.focus(); return }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    listRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
    listRef.current?.focus({ preventScroll: true })
  }, [loading, retrying, error])

  const retry = () => {
    if (retrying) return
    setRetrying(true)
    setError('') // 비웠다가 또 실패하면 다시 채움 → 화면 낭독기가 다시 읽음
    pendingFocus.current = true
    setReload((n) => n + 1)
  }

  const onWithdraw = async (a, route) => {
    const ok = await confirm({
      title: '지원을 철회할까요?',
      desc: '화주의 지원자 목록에서 빠져요. 같은 요청에는 철회한 것까지 합쳐 10번까지 지원할 수 있어요.',
      rows: [['경로', route], ['상차', dateTime(a.shipment?.pickupAt)], ['운송비', won(a.shipment?.estimatedFare)]],
      okLabel: '철회하기',
      danger: true,
    })
    if (!ok) return
    setBusyId(a.shipmentApplicationId)
    setActionError('')
    setNotice('')
    try {
      await withdrawApplication(a.shipmentApplicationId)
      setNotice('지원을 철회했어요.')
    } catch (err) {
      setActionError(errorMessage(err)) // 409: 그사이 선정 · 거절돼 검토 중이 아님
    } finally {
      setBusyId(null)
      pendingFocus.current = true // 누른 버튼이 사라지므로 목록으로
      setReload((n) => n + 1)
    }
  }

  const stale = loading && data != null // 다른 상태 · 쪽을 불러오는 중이라 지금 보이는 목록은 이전 것
  const shown = data?.status ?? status
  const dim = `transition-opacity motion-reduce:transition-none ${stale ? 'opacity-60' : ''}`
  const empty = EMPTY[shown] ?? EMPTY['']

  return (
    <>
      {confirmDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.applications} />}
        group="일감"
        title="내 지원"
        count={data && data.status === status ? data.totalElements : null}
        desc="지원한 공고와 화주의 검토 결과를 모아 봐요."
      />
      <p className="sr-only" role="status">{notice}</p>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <span id="apps-filter" className="sr-only">지원 상태</span>
          <Segment labelledBy="apps-filter" value={status} onChange={(v) => { setActionError(''); setNotice(''); go(v) }} options={FILTERS} className="sm:max-w-[520px]" />
        </div>
        <Alert live className="mx-5 mt-4 sm:mx-6">{error || actionError}</Alert>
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
            aria-label={`내 지원 ${FILTERS.find((f) => f.value === shown)?.label ?? '전체'} ${data.page}쪽`}
            aria-busy={stale || undefined}
            className={`scroll-mt-20 outline-none ${dim}`}
          >
            {data.content.length === 0 ? (
              <Empty
                bare
                art={empty[2]}
                title={empty[0]}
                desc={empty[1]}
                action={empty[3] && <Link to="/driver/open" className={buttonClass('primary')}>요청 찾기</Link>}
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.content.map((a) => (
                  <Row key={a.shipmentApplicationId} a={a} now={now} busy={busyId === a.shipmentApplicationId} onWithdraw={onWithdraw} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      {data && (
        <div aria-busy={stale || undefined} className={dim}>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { pendingFocus.current = true; go(status, p) }} />
        </div>
      )}
    </>
  )
}

/** 시도 + 시군구: "경기도 이천시" → "경기 이천시", "서울특별시 강남구" → "서울 강남구", "전라남도 순천시" → "전남 순천시" */
const SIDO_SHORT = { 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남' }
const shortSido = (s) => (s ? SIDO_SHORT[s] ?? s.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '') : '')
const area = (sido, sigungu) => [shortSido(sido), sigungu].filter(Boolean).join(' ') || '-'
/** 지원 시각: 하루 안이면 "12분 전 지원" · "방금 지원", 그보다 오래면 "11.9 14:02 지원" */
const appliedText = (at, now) => {
  const t = toMs(at)
  if (t == null) return null
  const ms = Math.max(0, now - t)
  if (ms >= 86400000) return `${dateTime(at)} 지원`
  const e = elapsedText(ms)
  return e === '방금' ? '방금 지원' : `${e} 전 지원`
}

function Row({ a, now, busy, onWithdraw }) {
  const s = a.shipment ?? {}
  const route = `${area(s.pickupSido, s.pickupSigungu)} → ${area(s.deliverySido, s.deliverySigungu)}`
  const st = APPLICATION_STATUS[a.status]
  const when = appliedText(a.appliedAt, now)
  return (
    <li className="px-5 py-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_130px_160px_220px] lg:items-center lg:gap-5">
      {/* 경로 + 상차 시각 */}
      <div className="min-w-0">
        <p className="text-[17px] font-bold leading-snug text-slate-900">{route}</p>
        <p className="mt-1 truncate text-[14px] text-slate-600">
          상차 <span className="tabular-nums">{dateTime(s.pickupAt)}</span>
          {s.title && <> · {s.title}</>}
        </p>
      </div>
      {/* 운송비 */}
      <p className="mt-2 text-[18px] font-bold tabular-nums text-slate-900 lg:mt-0 lg:text-right">{won(s.estimatedFare)}</p>
      {/* 상태: 작은 점 + 글자 (알약 없음) · 지원 시각 */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 lg:mt-0 lg:block">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-slate-800">
          <span className={`h-2 w-2 shrink-0 rounded-full ${st?.dot ?? 'bg-slate-400'}`} aria-hidden="true" />
          {a.statusLabel ?? st?.label ?? a.status}
        </p>
        {when && <p className="text-[13px] text-slate-600 lg:mt-0.5">{when}</p>}
      </div>
      {/* 행동: 검토 중이면 철회 + 공고 보기 */}
      <div className="mt-3 flex flex-wrap gap-2 lg:mt-0 lg:justify-end">
        {a.status === 'PENDING' && (
          <Button variant="outline" onClick={() => onWithdraw(a, route)} busy={busy} aria-label={`${route} 지원 철회`}>
            {busy ? '철회 중…' : '지원 철회'}
          </Button>
        )}
        <Link to={`/driver/open/${a.shipmentId}`} aria-label={`${route} 공고 보기`} className={`inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 motion-reduce:transition-none ${FOCUS}`}>공고 보기</Link>
      </div>
    </li>
  )
}
