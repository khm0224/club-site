import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { approveMember, getCompanyMembers, rejectMember } from '../../api/memberApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Field, Loading, Textarea } from '../../components/common/ui'
import { CARD, ENTER, INVALID_PLACEHOLDER, enterDelay, officeBtn } from '../../components/company/office'
import { BlockedNotice, NeutralChip, OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import OfficeToast from '../../components/company/OfficeToast'
import { fullDate } from '../../utils/format'

/*
 * 화주(운송사 ADMIN): 소속 기사 승인 · 거절 (P3-8, /company/members) — 사무용 겉모양
 * 탭 [승인 대기 | 재직 중 | 거절] — 세 목록을 한 번에 불러와 탭에 건수를 보여 줌 (주소 ?tab= 으로 기억)
 * 대기 줄: [승인] 바로 / [거절]은 줄 아래에 사유 칸이 열리고 사유가 있어야 확정 (서버도 사유 필수)
 * 회사 ADMIN 이 아니거나 회사 인증 전이면 서버가 403 + 문구 → 탭 대신 그 문구만 보여 줌 (회사 인증 문구면 [인증 정보 보기])
 * 처음 불러오기가 403 말고 다른 이유로 실패하면 [다시 불러오기] (같은 세 목록을 다시)
 * 승인 · 거절이 되면 오른쪽 아래 알림 + 세 목록 다시 불러옴. 실패 문구는 표 위에 그대로
 * 줄: 판 폭(container) 720 이상이면 칸 [이름 · 소속 | 연락처 | 날짜 | 상태 | 관리], 좁으면 세로로
 * 데이터: getCompanyMembers(status) / approveMember(id) / rejectMember(id, reason)
 */
const TABS = [
  { value: 'PENDING', label: '승인 대기' },
  { value: 'ACTIVE', label: '재직 중' },
  { value: 'REJECTED', label: '거절' },
]
const EMPTY_MSG = {
  PENDING: ['승인을 기다리는 기사가 없어요', '소속을 신청한 기사가 생기면 여기에 보여요.'],
  ACTIVE: ['재직 중인 기사가 없어요', '승인한 기사가 여기에 모여요.'],
  REJECTED: ['거절한 신청이 없어요', null],
}
const DATE_HEAD = { PENDING: '신청일', ACTIVE: '신청 · 소속 시작', REJECTED: '신청일' }
// 칸: 이름 · 소속 | 연락처 | 날짜 | 상태 | 관리 (대기 탭만 버튼). 720 미만은 [이름 | 상태] 다음 줄에 나머지 (order)
const COLS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 @min-[720px]:items-center @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_168px_104px_176px]'
// 좁을 때만 보이는 칸 이름 (넓으면 위 칸 머리가 있어 낭독기에만)
const Lbl = ({ children }) => <span className="mr-1.5 text-gray-600 @min-[720px]:sr-only">{children}</span>

export default function MembersPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'PENDING'
  const [lists, setLists] = useState(null) // { PENDING: [], ACTIVE: [], REJECTED: [] }
  const [blocked, setBlocked] = useState('') // 이 화면을 못 쓰는 사유 (403)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [toast, setToast] = useState(null)
  const headingRef = useRef(null)

  const fetchAll = () => Promise.all(TABS.map((t) => getCompanyMembers(t.value))).then((rs) => Object.fromEntries(TABS.map((t, i) => [t.value, rs[i].data ?? []])))
  const failFirst = (err) => (err?.response?.status === 403 ? setBlocked(errorMessage(err)) : setError(errorMessage(err)))
  // 승인 · 거절 뒤 다시 불러오기 (실패하면 목록은 그대로 두고 문구만)
  const load = async () => {
    try { setLists(await fetchAll()) } catch (err) { setError(errorMessage(err)) }
  }
  // 처음 불러오기 (lint: 효과 안에서 setState 를 바로 부르지 않게 then 체인으로, 떠난 뒤 온 응답은 버림)
  useEffect(() => {
    let alive = true
    fetchAll()
      .then((l) => alive && setLists(l))
      .catch((err) => alive && failFirst(err))
    return () => { alive = false }
  }, [])
  // 처음 불러오기 실패 → 같은 세 목록을 다시
  const retry = async () => {
    setRetrying(true)
    try { setLists(await fetchAll()); setError('') } catch (err) { failFirst(err) } finally { setRetrying(false) }
  }
  const closeToast = (hadFocus) => {
    setToast(null)
    if (hadFocus) headingRef.current?.focus()
  }

  const head = <OfficeHead headingRef={headingRef} title="소속 기사" desc="우리 회사 소속을 신청한 기사를 승인하거나 거절해요." className={ENTER} style={enterDelay(0)} />
  if (blocked) return <>{head}<div className="mt-5"><BlockedNotice message={blocked} /></div></>
  if (!lists) return <>{head}<div className="mt-5">{error ? <BlockedNotice message={error} onRetry={retry} busy={retrying} /> : <Loading />}</div></>

  const items = lists[tab]
  return (
    <>
      {head}
      <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
        <UnderlineTabs
          label="소속 기사"
          idPrefix="mem-tab"
          panelId="mem-panel"
          items={TABS.map((t) => ({ ...t, count: lists[t.value].length }))}
          value={tab}
          onChange={(v) => { setError(''); setParams(v === 'PENDING' ? {} : { tab: v }, { replace: true }) }}
        />
      </div>
      <div aria-live="polite"><Alert className="mt-4">{error}</Alert></div>
      <section id="mem-panel" role="tabpanel" aria-labelledby={`mem-tab-${tab}`} className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(2)}>
        {items.length === 0 ? (
          <Empty bare title={EMPTY_MSG[tab][0]} desc={EMPTY_MSG[tab][1]} />
        ) : (
          <div className="@container">
            <div aria-hidden="true" className={`hidden h-10 border-b border-gray-200 bg-gray-50 px-5 text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${COLS}`}>
              <span>이름</span><span>연락처</span><span>{DATE_HEAD[tab]}</span><span>상태</span><span className="text-right">{tab === 'PENDING' ? '관리' : ''}</span>
            </div>
            <ul>
              {items.map((m) => (
                <MemberRow key={m.companyMemberId} m={m} tab={tab}
                  onChanged={async (msg) => { setError(''); setToast({ id: Date.now(), text: msg }); await load() }}
                  onFail={(msg) => setError(msg)} />
              ))}
            </ul>
          </div>
        )}
      </section>
      <OfficeToast toast={toast} onClose={closeToast} />
    </>
  )
}

const STATE_CHIP = { PENDING: ['승인 대기', true], ACTIVE: ['재직 중', false], REJECTED: ['거절', false] }

function MemberRow({ m, tab, onChanged, onFail }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [reasonError, setReasonError] = useState('')

  const run = async (fn, msg) => {
    setBusy(true)
    try { await fn(); await onChanged(msg) } catch (err) { onFail(errorMessage(err)); setBusy(false) }
  }
  const approve = () => run(() => approveMember(m.companyMemberId), `${m.name}님을 승인했어요.`)
  const reject = (e) => {
    e.preventDefault()
    if (!reason.trim()) { setReasonError('거절 사유를 입력해 주세요.'); return }
    run(() => rejectMember(m.companyMemberId, reason.trim()), `${m.name}님의 신청을 거절했어요.`)
  }
  const [chip, attention] = STATE_CHIP[tab]

  return (
    <li className={`border-b border-gray-100 px-5 py-3.5 last:border-b-0 ${rejecting ? 'bg-gray-50' : ''}`}>
      <div className={COLS}>
        <p className="order-1 flex min-w-0 flex-wrap items-center gap-2 @min-[720px]:order-none">
          <b className="text-[16px] font-semibold leading-6 text-gray-900">{m.name}</b>
          {m.affiliationLabel && <span className="inline-flex h-[22px] items-center rounded border border-gray-300 bg-white px-1.5 text-[14px] font-semibold leading-5 text-gray-700">{m.affiliationLabel}</span>}
        </p>
        <p className="order-3 col-span-2 min-w-0 break-words text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1">
          <Lbl>연락처</Lbl><span className="break-all">{m.email}</span>{m.phone && <span className="block tabular-nums">{m.phone}</span>}
        </p>
        <p className="order-4 col-span-2 text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1">
          <Lbl>신청</Lbl><span className="tabular-nums">{fullDate(m.requestedAt)}</span>
          {tab === 'ACTIVE' && m.joinedAt && <span className="block"><span className="mr-1.5 text-gray-600">소속 시작</span><span className="tabular-nums">{fullDate(m.joinedAt)}</span></span>}
        </p>
        <p className="order-2 justify-self-end @min-[720px]:order-none @min-[720px]:justify-self-start"><span className="sr-only">상태 </span><NeutralChip attention={attention}>{chip}</NeutralChip></p>
        {tab === 'PENDING' && (
          <div className="order-5 col-span-2 flex gap-2 @min-[720px]:order-none @min-[720px]:col-span-1 @min-[720px]:justify-end">
            {!rejecting && <>
              <button type="button" className={officeBtn('outline')} onClick={() => { setRejecting(true); setReasonError('') }} disabled={busy} aria-label={`${m.name} 거절`}>거절</button>
              <button type="button" className={`${officeBtn('primary')} min-w-[72px]`} onClick={busy ? undefined : approve} aria-busy={busy || undefined} aria-label={busy ? undefined : `${m.name} 승인`}>{busy ? '처리 중…' : '승인'}</button>
            </>}
          </div>
        )}
        {tab === 'REJECTED' && m.rejectionReason && (
          <p className="order-6 col-span-full text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:pt-1.5"><span className="mr-1.5 text-gray-600">거절 사유</span>{m.rejectionReason}</p>
        )}
      </div>
      {tab === 'PENDING' && rejecting && (
        <form onSubmit={reject} aria-label={`${m.name} 거절 사유`} className={`mt-3 max-w-2xl space-y-3 border-t border-gray-200 pt-3 ${INVALID_PLACEHOLDER}`}>
          <Field skin="office" label="거절 사유" required error={reasonError}>
            <Textarea name="reason" value={reason} maxLength={500} autoFocus onChange={(e) => { setReason(e.target.value); setReasonError('') }} placeholder="예) 소속 확인이 되지 않습니다." />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={officeBtn('outline')} onClick={() => setRejecting(false)} disabled={busy}>취소</button>
            <button type="submit" className={`${officeBtn('primary')} min-w-[88px]`} onClick={busy ? (e) => e.preventDefault() : undefined} aria-busy={busy || undefined}>{busy ? '처리 중…' : '거절하기'}</button>
          </div>
        </form>
      )}
    </li>
  )
}
