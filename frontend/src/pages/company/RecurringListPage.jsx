import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { endRecurring, getRecurring, pauseRecurring, resumeRecurring } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Empty, Loading } from '../../components/common/ui'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { useConfirm } from '../../components/common/useConfirm'
import RecurringExceptions from '../../components/recurring/RecurringExceptions'
import OfficeToast from '../../components/company/OfficeToast'
import { BlockedNotice, Notice, OfficeHead, OfficeIcon } from '../../components/company/OfficeParts'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { fullDate } from '../../utils/format'

/*
 * 화주: 정기 배송 목록 (P5-1, /company/recurring) — 사무용 겉모양
 * - 탭: 운행 중 · 일시 중지 · 종료 (기본 = 운행 중, 없으면 다음 탭). 운행 중인 규칙이 종료된 것 사이에 섞이지 않게 상태별로 나눔
 * - 겉모양은 운송 관리(요청 목록)와 같게: 밑줄 탭(UnderlineTabs) → 흰 판 안 회색 바닥 위에 규칙마다 카드 (올리면 테두리 · 그림자)
 * - 규칙마다 따로 떨어진 카드: 왼쪽 4px 상태색 막대 + 상태 칩(점 + 글자, 색만으로 구분하지 않음)
 *   운행 중 = 초록, 일시 중지 = 주황, 종료 = 회색. (규칙은 운송이 아니라서 운송 6색은 쓰지 않음)
 * - 카드 안: 경로(제목 · 원본 요청) | 반복 요일 7칸(월~일, 도는 날만 진하게) + 상차 시각 크게 | 기간 · 남은 날 · 대수 · 우선 기사 | 관리 단추
 *   카드 폭 900 미만은 위아래로 쌓음
 * - [일시 중지](운행 중) [다시 시작](일시 중지) [종료](종료 전, 확인 판 한 번). 규칙은 요청 상세의 [정기 배송으로 설정]에서 만듦
 * - 성공 문구(만든 직후 · 중지 · 시작 · 종료)는 오른쪽 아래 알림, 실패는 위 오류 안내
 * - 카드 아래: 날짜 예외 (P5-3, 종료된 규칙은 못 정함)
 * 데이터: getRecurring() / pauseRecurring · resumeRecurring · endRecurring (id)
 */
const TABS = [
  { value: 'ACTIVE', label: '운행 중' },
  { value: 'PAUSED', label: '일시 중지' },
  { value: 'ENDED', label: '종료' },
]
const TONE = {
  ACTIVE: { bar: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-600' },
  PAUSED: { bar: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
  ENDED: { bar: 'bg-gray-300', chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
}
const WEEK = [['MON', '월'], ['TUE', '화'], ['WED', '수'], ['THU', '목'], ['FRI', '금'], ['SAT', '토'], ['SUN', '일']]
const hm = (t) => (t ?? '').slice(0, 5)
const DAY = 86400000
const dayMs = (d) => new Date(`${d}T00:00:00`).getTime()
/** 기간 옆 한마디: 시작 전이면 "N일 뒤 시작", 운행 중이면 "N일 남음"(오늘 끝나면 "오늘 끝"), 종료면 없음 */
function remainText(r) {
  if (r.status === 'ENDED' || !r.endDate) return ''
  const today = new Date()
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  if (r.startDate && dayMs(r.startDate) > t0) return `${Math.round((dayMs(r.startDate) - t0) / DAY)}일 뒤 시작`
  const left = Math.round((dayMs(r.endDate) - t0) / DAY)
  return left > 0 ? `${left}일 남음` : left === 0 ? '오늘 끝' : ''
}

export default function RecurringListPage() {
  const created = useLocation().state?.created ?? ''
  const [rules, setRules] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(() => (created ? { id: 1, text: created } : null))
  const [busyId, setBusyId] = useState(null)
  const [tab, setTab] = useState(null) // null = 아직 안 고름 → 규칙이 있는 첫 탭
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const headingRef = useRef(null)
  const toastSeq = useRef(1)

  const load = async () => {
    try { setRules((await getRecurring()).data ?? []); setLoadError('') } catch (err) { setLoadError(errorMessage(err)) }
  }
  useEffect(() => {
    let alive = true
    getRecurring()
      .then((res) => alive && setRules(res.data ?? []))
      .catch((err) => alive && setLoadError(errorMessage(err)))
    return () => { alive = false }
  }, [])

  const retry = async () => {
    setRetrying(true)
    await load()
    setRetrying(false)
  }

  const say = (text) => { toastSeq.current += 1; setToast({ id: toastSeq.current, text }) }
  const closeToast = (hadFocus) => {
    setToast(null)
    if (hadFocus) headingRef.current?.focus()
  }

  // msg = 화면 안내. 다시 시작은 서버가 "N일 치 요청을 바로 만들었습니다"를 알려 주므로 그 문구를 씀 (useServerMessage)
  const act = async (r, fn, msg, useServerMessage = false) => {
    setBusyId(r.recurringId)
    setError('')
    try {
      const res = await fn(r.recurringId)
      say(useServerMessage && res?.message ? res.message : msg)
      await load()
    } catch (err) {
      setToast(null)
      setError(errorMessage(err))
    } finally { setBusyId(null) }
  }
  const onEnd = async (r) => {
    const ok = await confirm({
      title: '정기 배송을 종료할까요?',
      desc: '종료하면 더 이상 요청이 자동으로 만들어지지 않고, 되돌릴 수 없어요. 이미 만들어진 요청은 그대로 남아요.',
      rows: [['경로', r.templateTitle], ['요일', `${r.repeatDaysLabel} ${hm(r.pickupTime)}`]],
      okLabel: '종료하기',
      cancelLabel: '돌아가기',
      danger: true,
    })
    if (ok) await act(r, endRecurring, '정기 배송을 종료했어요.')
  }

  const counts = Object.fromEntries(TABS.map((t) => [t.value, (rules ?? []).filter((r) => r.status === t.value).length]))
  const shownTab = tab ?? TABS.find((t) => counts[t.value] > 0)?.value ?? 'ACTIVE'
  const list = (rules ?? []).filter((r) => r.status === shownTab)

  return (
    <>
      {confirmDialog}
      <OfficeHead headingRef={headingRef} title="정기 배송" count={rules ? `${rules.length}건` : null} className={ENTER} style={enterDelay(0)}
        desc="정해진 요일마다 같은 요청을 자동으로 만들어요. 새 규칙은 요청 상세에서 [정기 배송으로 설정]을 눌러 만들어요." />

      <div aria-live="polite">{error && <Notice tone="error" className="mt-4">{error}</Notice>}</div>

      {!rules ? (
        loadError
          ? <div className="mt-5"><BlockedNotice message={loadError} onRetry={retry} busy={retrying} /></div>
          : <Loading />
      ) : rules.length === 0 ? (
        <section className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
          <Empty bare title="정기 배송이 없어요" desc="매주 같은 경로로 보낸다면 요청 상세에서 [정기 배송으로 설정]을 눌러 보세요."
            action={<Link to="/company/requests" className={officeBtn('primary', 'lg')}>내 요청 보기</Link>} />
        </section>
      ) : (
        <section aria-labelledby="rec-list-h" className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
          <h2 id="rec-list-h" className="sr-only">정기 배송 목록</h2>
          <UnderlineTabs label="정기 배송 상태" idPrefix="rec-tab" panelId="rec-panel" value={shownTab} onChange={setTab}
            items={TABS.map((t) => ({ ...t, count: counts[t.value] }))} />
          <div id="rec-panel" role="tabpanel" aria-labelledby={`rec-tab-${shownTab}`} className={`@container mt-4 overflow-hidden ${CARD}`}>
            {list.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-gray-600">
                {shownTab === 'ACTIVE' ? '운행 중인 정기 배송이 없어요.' : shownTab === 'PAUSED' ? '일시 중지한 정기 배송이 없어요.' : '종료한 정기 배송이 없어요.'}
              </p>
            ) : (
              <ul className="space-y-2 bg-[#F7F8FA] px-3 py-3">
                {list.map((r) => <RuleCard key={r.recurringId} r={r} busy={busyId === r.recurringId}
                  onPause={() => act(r, pauseRecurring, '일시 중지했어요. 다시 시작하기 전까지 요청이 만들어지지 않아요.')}
                  onResume={() => act(r, resumeRecurring, '다시 시작했어요.', true)}
                  onEnd={() => onEnd(r)} />)}
              </ul>
            )}
          </div>
        </section>
      )}

      <OfficeToast toast={toast} onClose={closeToast} />
    </>
  )
}

/** 규칙 카드 하나 */
function RuleCard({ r, busy, onPause, onResume, onEnd }) {
  const ended = r.status === 'ENDED'
  const tone = TONE[r.status] ?? TONE.ENDED
  const on = new Set(r.repeatDays ?? [])
  const route = r.pickupArea && r.deliveryArea ? `${r.pickupArea} → ${r.deliveryArea}` : ''
  const remain = remainText(r)
  return (
    <li className={`relative overflow-hidden ${CARD} transition-[border-color,box-shadow] duration-(--co-d1) ease-(--co-eio) hover:border-gray-300 hover:shadow-[0_6px_16px_-8px_rgba(16,24,40,0.18)] motion-reduce:transition-none`}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} />
      {/* 날짜 예외 위 칸 전체가 [원본 요청 보기] (링크의 after 가 칸을 덮음, 요청 목록 줄과 같은 방식). 관리 단추만 그 위로 올려 따로 눌림 */}
      <div className="relative grid gap-x-8 gap-y-4 py-4 pl-6 pr-5 transition-colors duration-(--co-d1) hover:bg-gray-50/70 motion-reduce:transition-none @min-[900px]:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)_auto] @min-[900px]:items-center">
        {/* 경로 */}
        <div className="min-w-0">
          <p className={`inline-flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold ${tone.chip}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
            <span className="sr-only">상태 </span>{r.statusLabel}
          </p>
          <p className={`mt-1.5 break-words text-[18px] font-bold leading-7 ${ended ? 'text-gray-700' : 'text-gray-900'}`}>{r.templateTitle}</p>
          {route && route !== r.templateTitle && <p className="text-[14px] leading-5 text-gray-600">{route}</p>}
          <Link to={`/company/requests/${r.templateShipmentId}`} className="-ml-1 mt-0.5 inline-flex min-h-10 items-center gap-0.5 rounded-md px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-800 hover:underline hover:underline-offset-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-600">
            원본 요청 보기<OfficeIcon name="right" size={16} />
          </Link>
        </div>

        {/* 일정: 요일 7칸 + 상차 시각 */}
        <div>
          <p className="text-[14px] font-semibold text-gray-600">매주 반복</p>
          <div className="mt-1.5 flex items-center gap-4">
            <ol className="flex gap-1" aria-label={`반복 요일 ${r.repeatDaysLabel}`}>
              {WEEK.map(([k, d]) => {
                const yes = on.has(k)
                return (
                  <li key={k} aria-hidden="true" className={`grid h-8 w-8 place-items-center rounded-md text-[14px] font-bold ${yes ? (ended ? 'bg-gray-500 text-white' : 'bg-indigo-700 text-white') : 'bg-gray-100 text-gray-600'}`}>{d}</li>
                )
              })}
            </ol>
            <p className="leading-none">
              <span className={`text-[22px] font-bold tabular-nums ${ended ? 'text-gray-700' : 'text-gray-900'}`}>{hm(r.pickupTime)}</span>
              <span className="ml-1 text-[14px] font-semibold text-gray-600">상차</span>
            </p>
          </div>
        </div>

        {/* 기간 · 대수 · 우선 기사 */}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px] leading-6">
          <dt className="text-[14px] text-gray-600">기간</dt>
          <dd className="tabular-nums text-gray-900">
            {/* 좁으면 "시작 ~" / "끝" 두 줄로만 나뉘게 (물결표만 따로 떨어지지 않게) */}
            <span className="whitespace-nowrap">{fullDate(r.startDate)} ~</span> <span className="whitespace-nowrap">{fullDate(r.endDate)}</span>
            {remain && <span className={`block text-[14px] font-semibold ${remain === '오늘 끝' ? 'text-amber-800' : 'text-gray-600'}`}>{remain}</span>}
          </dd>
          <dt className="text-[14px] text-gray-600">대수</dt>
          <dd className="tabular-nums text-gray-900">{r.vehicleCount}대</dd>
          <dt className="text-[14px] text-gray-600">우선 기사</dt>
          <dd className="min-w-0 break-words text-gray-900">{r.preferredDriverName || '없음'}</dd>
        </dl>

        {/* 관리 */}
        <div className="relative z-[1] flex flex-wrap gap-2 empty:hidden @min-[900px]:justify-end">
          {r.status === 'ACTIVE' && <BusyButton variant="outline" busy={busy} onClick={onPause}>일시 중지</BusyButton>}
          {r.status === 'PAUSED' && <BusyButton variant="primary" busy={busy} onClick={onResume}>다시 시작</BusyButton>}
          {!ended && <button type="button" className={`${officeBtn('danger')} disabled:cursor-not-allowed`} onClick={onEnd} disabled={busy}>종료</button>}
        </div>
      </div>
      {/* P5-3 날짜 예외 (종료된 규칙은 못 정함) */}
      {!ended && <RecurringExceptions rule={r} />}
    </li>
  )
}

/** 처리 중에는 누름만 막고(aria-busy) 글자는 "처리 중…" (공통 Button busy 와 같은 방식) */
function BusyButton({ variant, busy, onClick, children }) {
  return (
    <button type="button" aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={busy ? undefined : onClick}
      className={officeBtn(variant)}>
      {busy ? '처리 중…' : children}
    </button>
  )
}
