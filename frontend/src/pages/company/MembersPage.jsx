import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { approveMember, getCompanyMembers, rejectMember } from '../../api/memberApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, Field, LineIcon, Loading, PageHead, Tabs, Textarea } from '../../components/common/ui'
import { fullDate } from '../../utils/format'

/*
 * 화주(운송사 ADMIN): 소속 기사 승인 · 거절 (P3-8, /company/members)
 * 탭 [승인 대기 | 재직 중 | 거절] — 세 목록을 한 번에 불러와 탭에 건수를 보여 줌 (주소 ?tab= 으로 기억)
 * 대기 줄: [승인] 바로 / [거절]은 줄 아래에 사유 칸이 열리고 사유가 있어야 확정 (서버도 사유 필수)
 * 회사 ADMIN 이 아니거나 회사 인증 전이면 서버가 403 + 문구 → 탭 대신 그 문구만 보여 줌
 * 데이터: getCompanyMembers(status) / approveMember(id) / rejectMember(id, reason)
 */
const TABS = [
  { value: 'PENDING', label: '승인 대기' },
  { value: 'ACTIVE', label: '재직 중' },
  { value: 'REJECTED', label: '거절' },
]
const ICON = 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3.5 3.5 0 100-7M19 14.5A7 7 0 0122 21'
const EMPTY_MSG = {
  PENDING: ['승인을 기다리는 기사가 없어요', '소속을 신청한 기사가 생기면 여기에 보여요.'],
  ACTIVE: ['재직 중인 기사가 없어요', '승인한 기사가 여기에 모여요.'],
  REJECTED: ['거절한 신청이 없어요', null],
}

export default function MembersPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'PENDING'
  const [lists, setLists] = useState(null) // { PENDING: [], ACTIVE: [], REJECTED: [] }
  const [blocked, setBlocked] = useState('') // 이 화면을 못 쓰는 사유 (403)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const fetchAll = () => Promise.all(TABS.map((t) => getCompanyMembers(t.value))).then((rs) => Object.fromEntries(TABS.map((t, i) => [t.value, rs[i].data ?? []])))
  const load = async () => {
    try { setLists(await fetchAll()) } catch (err) { setError(errorMessage(err)) }
  }
  // 처음 불러오기 (lint: 효과 안에서 setState 를 바로 부르지 않게 then 체인으로, 떠난 뒤 온 응답은 버림)
  useEffect(() => {
    let alive = true
    fetchAll()
      .then((l) => alive && setLists(l))
      .catch((err) => alive && (err?.response?.status === 403 ? setBlocked(errorMessage(err)) : setError(errorMessage(err))))
    return () => { alive = false }
  }, [])

  const head = <PageHead icon={<LineIcon d={ICON} />} group="회사" title="소속 기사" desc="우리 회사 소속을 신청한 기사를 승인하거나 거절해요." />
  if (blocked) return <>{head}<Alert>{blocked}</Alert></>
  if (!lists) return <>{head}{error ? <Alert>{error}</Alert> : <Loading />}</>

  const items = lists[tab]
  return (
    <>
      {head}
      <div aria-live="polite" className="mb-4 space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <Tabs
          inCard
          label="소속 기사"
          items={TABS.map((t) => ({ ...t, count: lists[t.value].length }))}
          value={tab}
          onChange={(v) => { setError(''); setNotice(''); setParams(v === 'PENDING' ? {} : { tab: v }, { replace: true }) }}
        />
        <div role="tabpanel" aria-label={TABS.find((t) => t.value === tab).label}>
          {items.length === 0 ? (
            <Empty bare title={EMPTY_MSG[tab][0]} desc={EMPTY_MSG[tab][1]} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((m) => (
                <MemberRow key={m.companyMemberId} m={m} tab={tab} onChanged={async (msg) => { setError(''); setNotice(msg); await load() }} onFail={(msg) => { setNotice(''); setError(msg) }} />
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  )
}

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

  return (
    <li className="px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <b className="text-[16px] font-semibold text-slate-900">{m.name}</b>
            {m.affiliationLabel && <span className="inline-flex h-6 items-center rounded-md bg-slate-100 px-2 text-[13px] font-semibold text-slate-700">{m.affiliationLabel}</span>}
          </p>
          <p className="mt-1 text-[14px] text-slate-600">
            {m.email}{m.phone && <> · <span className="tabular-nums">{m.phone}</span></>}
          </p>
          <p className="mt-0.5 text-[13px] text-slate-500">
            신청 <span className="tabular-nums">{fullDate(m.requestedAt)}</span>
            {tab === 'ACTIVE' && m.joinedAt && <> · 소속 시작 <span className="tabular-nums">{fullDate(m.joinedAt)}</span></>}
          </p>
          {tab === 'REJECTED' && m.rejectionReason && <p className="mt-1.5 text-[14px] text-slate-700">거절 사유 · {m.rejectionReason}</p>}
        </div>
        {tab === 'PENDING' && !rejecting && (
          <div className="flex gap-2">
            <Button variant="outline" className="h-10 px-4" onClick={() => { setRejecting(true); setReasonError('') }} disabled={busy}>거절</Button>
            <Button className="h-10 px-5" onClick={approve} busy={busy}>{busy ? '처리 중…' : '승인'}</Button>
          </div>
        )}
      </div>
      {tab === 'PENDING' && rejecting && (
        <form onSubmit={reject} className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-4">
          <Field label="거절 사유" required error={reasonError}>
            <Textarea name="reason" value={reason} maxLength={500} autoFocus onChange={(e) => { setReason(e.target.value); setReasonError('') }} placeholder="예) 소속 확인이 되지 않습니다." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setRejecting(false)} disabled={busy}>취소</Button>
            <Button type="submit" className="h-10 px-5" busy={busy}>{busy ? '처리 중…' : '거절하기'}</Button>
          </div>
        </form>
      )}
    </li>
  )
}
