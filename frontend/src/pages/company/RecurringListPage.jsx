import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { endRecurring, getRecurring, pauseRecurring, resumeRecurring } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Empty, FOCUS, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import RecurringExceptions from '../../components/recurring/RecurringExceptions'
import OfficeToast from '../../components/company/OfficeToast'
import { BlockedNotice, NeutralChip, Notice, OfficeHead, OfficeIcon } from '../../components/company/OfficeParts'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { fullDate } from '../../utils/format'

/*
 * 화주: 정기 배송 목록 (P5-1, /company/recurring) — 사무용 겉모양
 * 규칙은 운송이 아니라서 운송 표(ShipmentTable) · 운송 6색을 쓰지 않음. 상태(진행 중 · 일시 중지 · 종료)는 회색 칩
 * 칸: 경로 | 반복 요일 | 상차 시각 | 기간 | 대수 | 우선 기사 | 상태 | 관리 (본문 1080 미만은 5칸으로 합침, 720 미만은 쌓기)
 * [일시 중지](진행 중) [다시 시작](일시 중지) [종료](종료 전, 확인 판 한 번). 규칙은 요청 상세의 [정기 배송으로 설정]에서 만듦
 * 성공 문구(만든 직후 · 중지 · 시작 · 종료)는 오른쪽 아래 알림, 실패는 위 오류 안내
 * 규칙 줄 아래: 날짜 예외 (P5-3, 종료된 규칙은 못 정함)
 * 데이터: getRecurring() / pauseRecurring · resumeRecurring · endRecurring (id)
 */
const COLS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[minmax(160px,1.6fr)_minmax(120px,1fr)_minmax(150px,1fr)_96px_minmax(200px,auto)] @min-[1080px]:grid-cols-[minmax(160px,1.6fr)_minmax(88px,1fr)_72px_minmax(120px,1fr)_48px_minmax(80px,1fr)_96px_minmax(200px,auto)]'
// 넓은 칸에서는 이름표를 머리 줄이 대신 (읽기 프로그램에는 남김)
const Lbl = ({ children }) => <span className="mr-1.5 font-normal text-gray-600 @min-[720px]:sr-only">{children}</span>
const hm = (t) => (t ?? '').slice(0, 5)

export default function RecurringListPage() {
  const created = useLocation().state?.created ?? ''
  const [rules, setRules] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(() => (created ? { id: 1, text: created } : null))
  const [busyId, setBusyId] = useState(null)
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
      ) : (
        <section aria-labelledby="rec-list-h" className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
          <h2 id="rec-list-h" className="sr-only">정기 배송 목록</h2>
          {rules.length === 0 ? (
            <Empty bare title="정기 배송이 없어요" desc="매주 같은 경로로 보낸다면 요청 상세에서 [정기 배송으로 설정]을 눌러 보세요."
              action={<Link to="/company/requests" className={officeBtn('primary', 'lg')}>내 요청 보기</Link>} />
          ) : (
            <div className="@container">
              <div aria-hidden="true" className={`hidden h-10 items-center border-b border-gray-200 bg-gray-50 px-5 text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${COLS}`}>
                <span>경로</span>
                <span className="@min-[1080px]:hidden">일정</span>
                <span className="hidden @min-[1080px]:block">반복 요일</span>
                <span className="hidden @min-[1080px]:block">상차 시각</span>
                <span>기간</span>
                <span className="hidden @min-[1080px]:block">대수</span>
                <span className="hidden @min-[1080px]:block">우선 기사</span>
                <span>상태</span>
                <span className="text-right">관리</span>
              </div>
              <ul>
                {rules.map((r) => <RuleRow key={r.recurringId} r={r} busy={busyId === r.recurringId}
                  onPause={() => act(r, pauseRecurring, '일시 중지했어요. 다시 시작하기 전까지 요청이 만들어지지 않아요.')}
                  onResume={() => act(r, resumeRecurring, '다시 시작했어요.', true)}
                  onEnd={() => onEnd(r)} />)}
              </ul>
            </div>
          )}
        </section>
      )}

      <OfficeToast toast={toast} onClose={closeToast} />
    </>
  )
}

/** 규칙 한 줄. DOM 순서 = 넓은 칸 순서, 720 미만만 order 로 [경로 | 상태] 다음 줄에 일정 · 기간 · 버튼 */
function RuleRow({ r, busy, onPause, onResume, onEnd }) {
  const ended = r.status === 'ENDED'
  const days = <>매주 <b className="font-semibold text-gray-900">{r.repeatDaysLabel}</b></>
  const time = <span className="tabular-nums">{hm(r.pickupTime)}</span>
  const period = <span className="tabular-nums">{fullDate(r.startDate)} ~ {fullDate(r.endDate)}</span>
  const driver = r.preferredDriverName || '없음'
  return (
    <li className="border-b border-gray-100 last:border-b-0">
      <div className={`items-start px-5 py-3.5 ${COLS}`}>
        <div className="order-1 min-w-0 @min-[720px]:order-none">
          <p className="break-words text-[16px] font-semibold leading-6 text-gray-900">{r.templateTitle}</p>
          <p className="text-[14px] leading-5 text-gray-600 @min-[1080px]:hidden"><span>우선 기사 </span>{driver}</p>
          <Link to={`/company/requests/${r.templateShipmentId}`} className={`-ml-1 inline-flex min-h-10 items-center gap-0.5 rounded-md px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-800 hover:underline hover:underline-offset-4 ${FOCUS}`}>
            원본 요청 보기<OfficeIcon name="right" size={16} />
          </Link>
        </div>
        {/* 일정: 좁은 칸은 요일 + 시각을 한 칸에, 넓은 칸은 따로 */}
        <p className="order-3 col-span-2 text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1 @min-[1080px]:hidden">
          <Lbl>일정</Lbl>{days} {time} 상차
        </p>
        <p className="hidden text-[15px] leading-6 text-gray-800 @min-[1080px]:block"><span className="sr-only">반복 요일 </span>{days}</p>
        <p className="hidden text-[15px] leading-6 text-gray-900 @min-[1080px]:block"><span className="sr-only">상차 시각 </span>{time}</p>
        <p className="order-4 col-span-2 text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1">
          <Lbl>기간</Lbl>{period}<span className="@min-[1080px]:hidden"> · <span className="tabular-nums">{r.vehicleCount}대</span></span>
        </p>
        <p className="hidden text-[15px] leading-6 tabular-nums text-gray-900 @min-[1080px]:block"><span className="sr-only">대수 </span>{r.vehicleCount}대</p>
        <p className="hidden min-w-0 break-words text-[15px] leading-6 text-gray-800 @min-[1080px]:block"><span className="sr-only">우선 기사 </span>{driver}</p>
        <p className="order-2 justify-self-end @min-[720px]:order-none @min-[720px]:justify-self-start">
          <span className="sr-only">상태 </span><NeutralChip>{r.statusLabel}</NeutralChip>
        </p>
        <div className="order-5 col-span-2 flex flex-wrap gap-2 empty:hidden @min-[720px]:order-none @min-[720px]:col-span-1 @min-[720px]:justify-end">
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
