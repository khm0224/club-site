import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getMyApplications, withdrawApplication } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import AssignmentDecision from '../../components/driver/AssignmentDecision'
import { APPLICATION_STATUS, agoText, areaShort, asPage, dateTime, deadlinePassed, num, untilText, won } from '../../utils/format'
import Pager from './open-list/Pager'
import { dayTime, vehicleText } from './open-list/requestText'
import FilterBar from './trip-row/FilterBar'
import TripButton from './trip-row/TripButton'
import MyTripsNav from './trip-row/MyTripsNav'
import TripHead from './trip-row/TripHead'
import { TripList, TripPanel } from './trip-row/TripPanel'
import TripRow from './trip-row/TripRow'
import { BTN_GO, BTN_PRIMARY, BTN_SECONDARY, dueClass } from './trip-row/tripStyle'
import { Icon } from '../../components/common/consoleIcons'

/*
 * 기사: 내 지원 (P3-3) — 공고에 낸 지원서와 화주의 검토 결과
 * 모양: 기사 "운송 줄" (trip-row, 시안 "Claude outputs/3차_계획서/시안/기사_내운송_통일.html")
 * 위: 상태 거르기 단추 (전체 · 검토 중 · 선정 · 거절 · 철회 · 취소, 키보드는 예전 Segment 와 같은 radio), 고른 값은 주소 ?status= 로 기억 (쪽은 ?page=)
 * 한 줄 = [상] 시도 시군구 → [하] 시도 시군구 / 상차 시각 · 필요 차량 / 상태 네모 · 수락 기한 · "○분 전 지원" · 제목 / 운송비 / [공고 보기 ⟩] 위 · [지원 철회] 아래
 *   응답에 거리 · 화주 이름이 없어서 km · km당 · 화주는 안 씀
 *   지원 철회는 검토 중(PENDING)만, 확인 판을 거침. 공고 보기 = /driver/open/{shipmentId} (마감이면 상세가 마감 안내를 보여 줌)
 *   거절(REJECTED)이면 화주가 쓴 사유 한 줄 "사유: …"
 * P3-5: 선정(SELECTED) 지원서의 배차(shipmentAssignmentId · assignmentStatus)
 *   PENDING = "선정 · 수락 대기" + [거절] [배차 수락] (AssignmentDecision layout="stack", 버튼 칸 폭 전체를 반반) → 처리 뒤 목록 다시 불러옴
 *     수락 기한은 상태 옆 부가 정보 칸에 (1시간 안 = 빨강). 지나면 "수락 기한이 지났어요" + 두 버튼 잠김(AssignmentDecision)
 *   ACCEPTED · DEPARTED · PICKED_UP = "배차 확정" + 진행 중에서 보기, DELIVERED · COMPLETED = "운송 완료" + 운송 내역 보기
 *   배차를 거절했거나 취소된 지원서는 CANCELLED("배차 취소됨"), 버튼 없음 (공고 보기만, 다시 열린 요청에 다시 지원할 수 있음)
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
  { value: 'CANCELLED', label: '취소' },
]
const FILTER_VALUES = FILTERS.map((f) => f.value)
// 주소의 status · page 가 이상하면 기본값으로
const cleanStatus = (v) => (v != null && FILTER_VALUES.includes(v) ? v : '')
const cleanPage = (v) => (v != null && /^\d+$/.test(v) && Number(v) >= 1 ? Number(v) : 1)

// 빈 화면: [제목, 설명, 그림(EmptyArt 상태 코드), 요청 찾기 버튼]
const EMPTY = {
  '': ['아직 지원한 공고가 없어요', '요청 찾기에서 맞는 공고에 지원해 보세요.', undefined, true],
  PENDING: ['검토 중인 지원이 없어요', '지원하면 화주가 검토하는 동안 여기에 있어요.', 'REQUESTED', true],
  SELECTED: ['선정된 지원이 없어요', '화주가 기사님을 고르면 여기서 배차를 수락하거나 거절해요.', 'ASSIGNED', false],
  REJECTED: ['거절된 지원이 없어요', '화주가 거절하면 사유와 함께 여기에 남아요.', 'CANCELLED', false],
  WITHDRAWN: ['철회한 지원이 없어요', '검토 중에 철회한 지원이 여기에 남아요.', 'CANCELLED', false],
  CANCELLED: ['취소된 지원이 없어요', '선정 뒤 배차를 거절했거나 배차가 취소된 지원이 여기에 남아요.', 'CANCELLED', false],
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
  const [confirm, confirmDialog] = useConfirm({ tone: 'console' })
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
      rows: [['경로', route], ['상차', dateTime(a.shipment?.pickupAt)], ['받는 금액', won(a.shipment?.estimatedFare)]],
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

  // 배차 수락 · 거절 · 그사이 바뀜(409 · 404) 뒤: 목록 다시 불러오고 목록으로 포커스
  const onDecision = (result, msg) => {
    setActionError(result === 'stale' ? msg || '배차 상태가 바뀌었어요. 목록을 새로 불러왔어요.' : '')
    setNotice(result === 'accepted' ? '배차를 수락했어요. 진행 중에서 운행을 시작해요.' : result === 'rejected' ? '배차를 거절했어요.' : '')
    pendingFocus.current = true
    setReload((n) => n + 1)
  }

  const stale = loading && data != null // 다른 상태 · 쪽을 불러오는 중이라 지금 보이는 목록은 이전 것
  const shown = data?.status ?? status
  const dim = stale ? 'opacity-60' : '' // 바로 흐리게 (움직임 없음, 작은모양_통일 규칙 4)
  const empty = EMPTY[shown] ?? EMPTY['']

  return (
    <div className="break-keep">
      <MyTripsNav />
      {confirmDialog}
      <TripHead
        title="내 지원"
        count={data && data.status === status ? num(data.totalElements) : null}
        desc="지원한 공고와 화주의 검토 결과예요. 선정되면 여기서 배차를 수락해요."
      />
      <p className="sr-only" role="status">{notice}</p>

      <span id="apps-filter" className="sr-only">지원 상태</span>
      <FilterBar kind="radio" labelledBy="apps-filter" value={status} onChange={(v) => { setActionError(''); setNotice(''); go(v) }} options={FILTERS} className="mt-3 sm:mt-4" />

      <Alert live tone="console" className="mt-4">{error || actionError}</Alert>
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
          aria-label={`내 지원 ${FILTERS.find((f) => f.value === shown)?.label ?? '전체'} ${data.page}쪽`}
          aria-busy={stale || undefined}
          left="경로 · 상차 · 상태"
          right="금액"
          className={`mt-3 sm:mt-4 ${dim}`}
        >
          {data.content.length === 0 ? (
            <Empty
              tone="console"
              bare
              art={empty[2]}
              title={empty[0]}
              desc={empty[1]}
              action={empty[3] && <Link to="/driver/open" className={BTN_PRIMARY}>요청 찾기</Link>}
            />
          ) : (
            <TripList>
              {data.content.map((a, i) => (
                <li key={a.shipmentApplicationId}>
                  <Row a={a} now={now} striped={i % 2 === 1} busy={busyId === a.shipmentApplicationId} onWithdraw={onWithdraw} onDecision={onDecision} />
                </li>
              ))}
            </TripList>
          )}
          <Pager page={data.page} totalPages={data.totalPages} onChange={(p) => { pendingFocus.current = true; go(status, p) }} />
        </TripPanel>
      )}
    </div>
  )
}

const route = (s) => `${areaShort(s.pickupSido, s.pickupSigungu)} → ${areaShort(s.deliverySido, s.deliverySigungu)}`
const CONFIRMED = ['ACCEPTED', 'DEPARTED', 'PICKED_UP']
const FINISHED = ['DELIVERED', 'COMPLETED']
// 끝났지만 운송하지 않은 지원서 → 금액 줄 긋기
const ENDED = ['REJECTED', 'WITHDRAWN', 'CANCELLED']
const TONE_OF = { PENDING: 'wait', SELECTED: 'go', REJECTED: 'off', WITHDRAWN: 'off', CANCELLED: 'off' }

/** 상태: 선정된 지원서는 배차 상태까지 (수락 대기 · 배차 확정 · 운송 완료) */
function statusOf(a) {
  const base = { label: a.statusLabel ?? APPLICATION_STATUS[a.status]?.label ?? a.status, tone: TONE_OF[a.status] ?? 'off' }
  if (a.status !== 'SELECTED' || !a.assignmentStatus) return base
  if (a.assignmentStatus === 'PENDING') return { label: '선정 · 수락 대기', tone: 'go' }
  if (CONFIRMED.includes(a.assignmentStatus)) return { label: '배차 확정', tone: 'go' }
  if (FINISHED.includes(a.assignmentStatus)) return { label: '운송 완료', tone: 'done' }
  return base
}

function Row({ a, now, striped, busy, onWithdraw, onDecision }) {
  const s = a.shipment ?? {}
  const r = route(s)
  const asg = a.status === 'SELECTED' ? a.assignmentStatus : null
  const deciding = asg === 'PENDING' && a.shipmentAssignmentId != null
  const vehicle = vehicleText(s)
  // 할 일(철회 · 수락 · 거절)이 없는 줄: 휴대폰에서는 줄 전체가 첫 보러 가기 링크 (버튼 줄 숨김). 640px 이상은 그대로
  const goOnly = a.status !== 'PENDING' && !deciding
  const go = CONFIRMED.includes(asg) ? { to: '/driver/ongoing', label: `${r} 진행 중에서 보기` }
    : FINISHED.includes(asg) ? { to: '/driver/history', label: `${r} 운송 내역 보기` }
    : { to: `/driver/open/${a.shipmentId}`, label: `${r} 공고 보기` }
  // 수락 기한: 눈으로는 이 칸에서 (1시간 안 = 빨강). 화면 낭독기는 AssignmentDecision 의 기한 줄(버튼 설명)로 읽음
  const due = deciding && a.acceptDeadline
    ? <span aria-hidden="true" className={dueClass(a.acceptDeadline, now)}>{deadlinePassed(a.acceptDeadline, now) ? '수락 기한이 지났어요' : `${untilText(a.acceptDeadline)}까지 응답`}</span>
    : null
  return (
    <TripRow
      striped={striped}
      route={{ from: areaShort(s.pickupSido, s.pickupSigungu), to: areaShort(s.deliverySido, s.deliverySigungu) }}
      when={s.pickupAt ? `${dayTime(s.pickupAt)} 상차` : '상차 시각 없음'}
      whenTail={vehicle !== '-' ? vehicle : null}
      status={statusOf(a)}
      meta={[due, agoText(a.appliedAt, now, '지원'), s.title]}
      reason={a.status === 'REJECTED' && a.rejectionReason ? `사유: ${a.rejectionReason}` : null}
      amount={s.estimatedFare}
      dim={ENDED.includes(a.status)}
      rowLink={goOnly ? go : undefined}
      actions={(
        // [거절 | 배차 수락] 한 쌍은 맨 앞 (TripRow 버튼 칸 규칙). 검토 중은 [공고 보기] 위, [지원 철회] 아래 — 되돌리기는 주 동작이 아니라 뒤로
        // 검토 중 모양: 공고 보기 = 굵은 검정 테두리(BTN_SECONDARY), 지원 철회 = 테두리 없는 빨간 밑줄 글자(quiet)
        <>
          {deciding && (
            <AssignmentDecision
              layout="stack"
              assignmentId={a.shipmentAssignmentId}
              summary={{ route: r, pickupAt: s.pickupAt, fare: s.estimatedFare }}
              deadline={a.acceptDeadline}
              name={r}
              onDone={onDecision}
            />
          )}
          {CONFIRMED.includes(asg) && <Link to="/driver/ongoing" aria-label={`${r} 진행 중에서 보기`} className={BTN_GO}>진행 중에서 보기<Icon name="right" size={16} /></Link>}
          {FINISHED.includes(asg) && <Link to="/driver/history" aria-label={`${r} 운송 내역 보기`} className={BTN_GO}>운송 내역 보기<Icon name="right" size={16} /></Link>}
          <Link to={`/driver/open/${a.shipmentId}`} aria-label={`${r} 공고 보기`} className={a.status === 'PENDING' ? BTN_SECONDARY : BTN_GO}>공고 보기<Icon name="right" size={16} /></Link>
          {a.status === 'PENDING' && (
            <TripButton variant="quiet" onClick={() => onWithdraw(a, r)} busy={busy} aria-label={`${r} 지원 철회`}>
              {busy ? '철회 중…' : '지원 철회'}
            </TripButton>
          )}
        </>
      )}
    />
  )
}
