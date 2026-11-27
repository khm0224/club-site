import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminSanctions, revokeSanction } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Empty, FOCUS, Loading } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import { officeBtn } from '../../components/company/office'
import { Notice, OfficeHead } from '../../components/company/OfficeParts'
import Collapse, { Chevron } from '../../components/company/detail/Collapse'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { ListCard, ListFoot, LoadError, ToneChip } from '../../components/admin/AdminParts'
import { rowAnchorId, useAdminCounts, useFocusAfterReload, useTabParam } from '../../components/admin/admin'
import AppealReplyDialog from '../../components/report/AppealReplyDialog'
import SanctionDialog from '../../components/report/SanctionDialog'
import { useModal } from '../../components/report/useModal'
import { asPage, dateTime, num } from '../../utils/format'

/*
 * 관리자 제재 목록 (3차 C1, D-18): 전체 · 효력 중 · 이의 제기 대기 → 제재 취소 · 이의 제기에 답
 * 취소하면 줄은 지워지지 않고 취소한 관리자 · 시각 · 사유가 남음. 영구 정지를 취소하면 그 사람이 다시 로그인할 수 있음
 * 사무용 겉모양: 판 하나 안에 한 건씩 (위: 대상 · 종류 · 상태 | 기간 · 준 시각 · 신고 | 버튼, 아래: 사유 · 취소 · 이의 · 답 이름표 줄)
 * 상태 칩은 색 + 글자: 효력 중 빨강 · 경고 주황 · 기간 끝남 · 취소됨 회색. 손댈 것("아직 답하지 않았어요")은 주황 글자
 * 탭은 주소(?tab=)에 둠 · 이의 제기 대기 탭 옆에 건수 · 처리하면 사이드바 건수도 다시 부름
 * "회원에게 바로 제재" 결과는 같은 자리에 닫을 때까지 남는 안내 (무거운 일이라 저절로 사라지지 않음)
 */
// 전체를 맨 왼쪽에 (다른 관리자 탭과 같은 순서). 처음 열면 할 일이 있는 '이의 제기 대기'
const TABS = [
  { value: '', label: '전체' },
  { value: 'appeal', label: '이의 제기 대기' },
  { value: 'active', label: '효력 중' },
]
const FILTER = { appeal: { appealPending: true }, active: { activeOnly: true }, '': {} }

// 지금 상태: 취소됨 > 효력 중 > (경고) > 기간 끝남 — [글자, 칩 색]
function stateOf(s) {
  if (s.revokedAt) return ['취소됨', 'gray']
  if (s.active) return ['효력 중', 'red']
  if (s.sanctionType === 'WARNING') return ['경고 (기록)', 'amber']
  return ['기간 끝남', 'gray']
}

export default function AdminSanctionsPage() {
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), 'appeal')
  const { counts, refreshCounts } = useAdminCounts()
  const tabs = useMemo(() => TABS.map((t) => (t.value === 'appeal' && counts?.appeal ? { ...t, count: counts.appeal, hot: true } : t.value === 'active' && counts?.active ? { ...t, count: counts.active } : t)), [counts])
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [askReason, reasonDialog] = useReason({ skin: 'office' })
  const [askReply, replyDialog] = useModal(AppealReplyDialog)
  const [askDirect, directDialog] = useModal(SanctionDialog)
  const [done, setDone] = useState('')
  const headingRef = useRef(null)
  const markFocus = useFocusAfterReload(data, 'sanction', headingRef)

  const load = useCallback(async (t, p) => {
    try {
      const res = await getAdminSanctions({ ...FILTER[t], page: p, size: 20 })
      setData(asPage(res.data))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => { Promise.resolve().then(() => load(tab, page)) }, [load, tab, page])

  const onRevoke = async (s) => {
    const res = await askReason({
      title: `${s.userName}님의 「${s.typeLabel}」 제재를 취소할까요?`,
      desc: s.sanctionType === 'BAN' ? '영구 정지를 취소하면 이 계정이 다시 로그인할 수 있어요. 정지 때 끊긴 이전 로그인은 되살아나지 않아서 다시 로그인해야 해요.' : '취소하면 바로 효력이 없어져요.',
      label: '취소 사유', okLabel: '제재 취소', cancelLabel: '돌아가기', danger: true,
      onSubmit: (reason) => revokeSanction(s.sanctionId, reason),
    })
    if (res) { markFocus(s.sanctionId); refreshCounts(); await load(tab, page) }
  }
  const onReply = async (s) => {
    const res = await askReply({ sanction: s })
    if (res) { markFocus(s.sanctionId); refreshCounts(); await load(tab, page) }
  }

  // 신고 없이 회원에게 바로 제재 (이메일로 찾음). 성공하면 제재 전체 탭으로 가서 방금 준 것이 맨 위에 보이게
  const onDirect = async () => {
    const res = await askDirect({ direct: true })
    if (!res) return
    setDone(`${res.userName}님에게 「${res.typeLabel}」 제재를 줬어요.`)
    refreshCounts()
    if (tab === '' && page === 1) await load('', 1)
    else { setTab(''); setPage(1); setData(null) }
  }
  // 안내를 닫으면 닫기 버튼이 사라지므로 포커스는 화면 제목으로
  const closeDone = () => { setDone(''); headingRef.current?.focus() }

  const rows = data?.content ?? []
  return (
    <>
      {reasonDialog}
      {replyDialog}
      {directDialog}
      <OfficeHead title="제재" count={data ? `${num(data.totalElements)}건` : null} headingRef={headingRef} className="mb-4"
        desc="준 제재를 보고, 잘못 준 제재는 취소하고, 이의 제기에 답해요. 신고를 근거로 한 제재는 신고 상세에서 줘요."
        right={<button type="button" onClick={onDirect} className={officeBtn('outline', 'lg')}>회원에게 바로 제재</button>} />
      <div role="status">
        {done && (
          <Notice tone="info" className="mb-4"
            action={<button type="button" onClick={closeDone} aria-label="알림 닫기" className={`inline-flex h-10 shrink-0 items-center rounded-lg px-3 text-[15px] font-semibold text-indigo-800 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-indigo-100 hover:text-indigo-950 motion-reduce:transition-none ${FOCUS}`}>닫기</button>}>
            {done}
          </Notice>
        )}
      </div>
      <UnderlineTabs label="제재 보기" items={tabs} value={tab} onChange={(v) => { setTab(v); setPage(1); setData(null) }} idPrefix="sanction" panelId="sanction-panel" />
      <div id="sanction-panel" role="tabpanel" aria-labelledby={`sanction-${tab || 'all'}`} className="mt-4">
        <LoadError error={error} showRetry={!data} onRetry={() => load(tab, page)} />
        {!data && !error && <Loading />}
        {data && rows.length === 0 && <ListCard label="제재 목록"><Empty bare title={tab === 'appeal' ? '답을 기다리는 이의 제기가 없어요' : '해당하는 제재가 없어요'} /></ListCard>}
        {rows.length > 0 && (
          <ListCard label="제재 목록">
            <ul>{rows.map((s) => <Row key={s.sanctionId} s={s} onReply={onReply} onRevoke={onRevoke} />)}</ul>
          </ListCard>
        )}
        <ListFoot data={data} onChange={setPage} />
      </div>
    </>
  )
}

function Row({ s, onReply, onRevoke }) {
  const canReply = s.appealText && !s.appealReply && !s.revokedAt
  const state = stateOf(s)
  // 사유 · 이의 제기 · 답은 접어 둠. 답할 이의 제기가 있으면 처음부터 펼침
  const [open, setOpen] = useState(!!canReply)
  const panelId = useId()
  const lines = [['당사자에게 보인 사유', s.reason]]
  if (s.revokedAt) lines.push(['취소', <><span className="tabular-nums">{dateTime(s.revokedAt)}</span> · {s.revokeReason}</>])
  if (s.appealText) {
    lines.push([<>이의 제기 <span className="block tabular-nums">{dateTime(s.appealedAt)}</span></>, s.appealText])
    if (s.appealReply) lines.push([<>답 <span className="block tabular-nums">{dateTime(s.appealRepliedAt)}</span></>, s.appealReply])
    else if (!s.revokedAt) lines.push(['답', <span className="font-semibold text-amber-800">아직 답하지 않았어요.</span>])
  }
  return (
    <li className={`border-b border-gray-100 px-4 py-4 last:border-b-0 sm:px-5 ${canReply ? 'shadow-[inset_3px_0_0_#F59E0B]' : ''}`}>
      <div className="grid gap-y-2 @min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_240px] @min-[720px]:items-start @min-[720px]:gap-x-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id={rowAnchorId('sanction', s.sanctionId)} tabIndex={-1} className="break-words rounded text-[16px] font-bold leading-6 text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
            {s.userName}님 · {s.typeLabel}
          </h2>
          <ToneChip tone={state[1]}>{state[0]}</ToneChip>
          {s.appealText && <span className={`text-[13px] font-semibold ${canReply ? 'text-amber-800' : 'text-gray-600'}`}>{canReply ? '이의 제기 · 답 전' : '이의 제기 · 답함'}</span>}
        </div>
        <div className="min-w-0 text-[14px] leading-6 tabular-nums text-gray-700">
          {s.sanctionType === 'SUSPENSION' && <p>기간 {dateTime(s.startsAt)} ~ {dateTime(s.endsAt)}</p>}
          <p>{dateTime(s.createdAt)} · {s.createdByName}</p>
          {s.reportId != null && (
            <Link to={`/admin/reports/${s.reportId}`} className={`-ml-1 inline-flex min-h-10 items-center rounded-md px-1 font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 ${FOCUS}`}>신고 {s.reportId}</Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 @min-[720px]:justify-end">
          <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}
            className={`inline-flex h-11 items-center gap-1 rounded-lg px-2.5 text-[15px] font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 ${FOCUS}`}>
            {open ? '접기' : '자세히'}<Chevron open={open} />
          </button>
          {canReply && <button type="button" onClick={() => onReply(s)} className={officeBtn('primary', 'lg')}>이의 제기에 답하기</button>}
          {!s.revokedAt && <button type="button" onClick={() => onRevoke(s)} className={officeBtn('outline', 'lg')}>제재 취소</button>}
        </div>
      </div>
      <Collapse id={panelId} open={open}>
        <dl className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
          {lines.map(([label, value], i) => (
            <div key={i} className="grid gap-0.5 py-2.5 @min-[720px]:grid-cols-[160px_minmax(0,1fr)] @min-[720px]:gap-4">
              <dt className="text-[14px] font-medium leading-6 text-gray-600">{label}</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Collapse>
    </li>
  )
}
