import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminSanctions, revokeSanction } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Empty, FOCUS, Loading, Pagination, Tabs } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import AppealReplyDialog from '../../components/report/AppealReplyDialog'
import SanctionDialog from '../../components/report/SanctionDialog'
import { useModal } from '../../components/report/useModal'
import { asPage, dateTime } from '../../utils/format'

/*
 * 관리자 제재 목록 (3차 C1, D-18): 전체 · 효력 중 · 이의 제기 대기 → 제재 취소 · 이의 제기에 답
 * 취소하면 줄은 지워지지 않고 취소한 관리자 · 시각 · 사유가 남음. 영구 정지를 취소하면 그 사람이 다시 로그인할 수 있음
 */
const TABS = [
  { value: 'appeal', label: '이의 제기 대기' },
  { value: 'active', label: '효력 중' },
  { value: '', label: '전체' },
]
const FILTER = { appeal: { appealPending: true }, active: { activeOnly: true }, '': {} }

// 지금 상태: 취소됨 > 효력 중 > (경고) > 기간 끝남
function stateOf(s) {
  if (s.revokedAt) return { text: '취소됨', cls: 'text-slate-600' }
  if (s.active) return { text: '효력 중', cls: 'font-bold text-rose-700' }
  if (s.sanctionType === 'WARNING') return { text: '경고 (기록)', cls: 'text-slate-600' }
  return { text: '기간 끝남', cls: 'text-slate-600' }
}

export default function AdminSanctionsPage() {
  const [tab, setTab] = useState('appeal')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [askReason, reasonDialog] = useReason()
  const [askReply, replyDialog] = useModal(AppealReplyDialog)
  const [askDirect, directDialog] = useModal(SanctionDialog)
  const [done, setDone] = useState('')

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
    if (res) await load(tab, page)
  }
  const onReply = async (s) => {
    const res = await askReply({ sanction: s })
    if (res) await load(tab, page)
  }

  // 신고 없이 회원에게 바로 제재 (이메일로 찾음). 성공하면 제재 전체 탭으로 가서 방금 준 것이 맨 위에 보이게
  const onDirect = async () => {
    const res = await askDirect({ direct: true })
    if (!res) return
    setDone(`${res.userName}님에게 「${res.typeLabel}」 제재를 줬어요.`)
    if (tab === '' && page === 1) await load('', 1)
    else { setTab(''); setPage(1); setData(null) }
  }

  const rows = data?.content ?? []
  return (
    <>
      {reasonDialog}
      {replyDialog}
      {directDialog}
      <AppTitle title="제재" desc="준 제재를 보고, 잘못 준 제재는 취소하고, 이의 제기에 답해요. 신고를 근거로 한 제재는 신고 상세에서 줘요."
        right={<Button variant="outline" onClick={onDirect}>회원에게 바로 제재</Button>} />
      <Alert type="success" live className="mb-4" onClose={() => setDone('')}>{done}</Alert>
      <Tabs label="제재 보기" items={TABS} value={tab} onChange={(v) => { setTab(v); setPage(1); setData(null) }} />
      <Alert live className="mb-4">{error}</Alert>
      {error && !data && <Button variant="outline" onClick={() => load(tab, page)}>다시 불러오기</Button>}
      {!data && !error && <Loading />}
      {data && rows.length === 0 && <Empty title={tab === 'appeal' ? '답을 기다리는 이의 제기가 없어요' : '해당하는 제재가 없어요'} />}
      {rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((s) => {
            const st = stateOf(s)
            const canReply = s.appealText && !s.appealReply && !s.revokedAt
            return (
              <li key={s.sanctionId} className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-bold text-slate-900">{s.userName}님 · {s.typeLabel} <span className={`ml-1 text-[14px] ${st.cls}`}>{st.text}</span></p>
                    <p className="text-[13px] tabular-nums text-slate-600">
                      {dateTime(s.createdAt)} · {s.createdByName}
                      {s.sanctionType === 'SUSPENSION' && ` · ${dateTime(s.startsAt)} ~ ${dateTime(s.endsAt)}`}
                      {s.reportId != null && <> · <Link to={`/admin/reports/${s.reportId}`} className={`rounded underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>신고 {s.reportId}</Link></>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canReply && <Button size="sm" onClick={() => onReply(s)}>이의 제기에 답하기</Button>}
                    {!s.revokedAt && <Button size="sm" variant="outline" onClick={() => onRevoke(s)}>제재 취소</Button>}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-800"><span className="block text-[13px] font-semibold text-slate-600">당사자에게 보인 사유</span>{s.reason}</p>
                {s.revokedAt && <p className="mt-2 text-[14px] text-slate-700">취소 {dateTime(s.revokedAt)} · {s.revokeReason}</p>}
                {s.appealText && (
                  <div className="mt-2 space-y-1.5 text-[14px]">
                    <p className="whitespace-pre-wrap break-words"><b className="font-semibold text-slate-900">이의 제기</b> <span className="tabular-nums text-slate-600">{dateTime(s.appealedAt)}</span><br />{s.appealText}</p>
                    {s.appealReply
                      ? <p className="whitespace-pre-wrap break-words"><b className="font-semibold text-slate-900">답</b> <span className="tabular-nums text-slate-600">{dateTime(s.appealRepliedAt)}</span><br />{s.appealReply}</p>
                      : !s.revokedAt && <p className="font-semibold text-amber-700">아직 답하지 않았어요.</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </>
  )
}
