import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { endRecurring, getRecurring, pauseRecurring, resumeRecurring } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, LineIcon, Loading, PageHead } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import RecurringExceptions from '../../components/recurring/RecurringExceptions'
import { fullDate } from '../../utils/format'

/*
 * 화주: 정기 배송 목록 (P5-1, /company/recurring)
 * 내가 만든 규칙: 경로 · 요일 · 시각 · 기간 · 대수 · 우선 기사 · 상태, [일시 중지] [다시 시작] [종료]
 * 종료는 되돌릴 수 없어서 확인 판을 한 번 거침. 규칙은 요청 상세의 [정기 배송으로 설정]에서 만듦
 * 데이터: getRecurring() / pauseRecurring · resumeRecurring · endRecurring (id)
 */
const ICON = 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3'
const DOT = { ACTIVE: 'bg-emerald-500', PAUSED: 'bg-amber-500', ENDED: 'bg-slate-400' }

export default function RecurringListPage() {
  const created = useLocation().state?.created ?? ''
  const [rules, setRules] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(created)
  const [busyId, setBusyId] = useState(null)
  const [confirm, confirmDialog] = useConfirm()

  const load = async () => {
    try { setRules((await getRecurring()).data ?? []) } catch (err) { setError(errorMessage(err)) }
  }
  useEffect(() => {
    let alive = true
    getRecurring()
      .then((res) => alive && setRules(res.data ?? []))
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [])

  // msg = 화면 안내. 다시 시작은 서버가 "N일 치 요청을 바로 만들었습니다"를 알려 주므로 그 문구를 씀 (useServerMessage)
  const act = async (r, fn, msg, useServerMessage = false) => {
    setBusyId(r.recurringId)
    setError('')
    try { const res = await fn(r.recurringId); setNotice(useServerMessage && res?.message ? res.message : msg); await load() } catch (err) { setNotice(''); setError(errorMessage(err)) } finally { setBusyId(null) }
  }
  const onEnd = async (r) => {
    const ok = await confirm({
      title: '정기 배송을 종료할까요?',
      desc: '종료하면 더 이상 요청이 자동으로 만들어지지 않고, 되돌릴 수 없어요. 이미 만들어진 요청은 그대로 남아요.',
      rows: [['경로', r.templateTitle], ['요일', `${r.repeatDaysLabel} ${r.pickupTime.slice(0, 5)}`]],
      okLabel: '종료하기',
      cancelLabel: '돌아가기',
      danger: true,
    })
    if (ok) await act(r, endRecurring, '정기 배송을 종료했어요.')
  }

  return (
    <>
      {confirmDialog}
      <PageHead icon={<LineIcon d={ICON} />} group="운송 관리" title="정기 배송" count={rules?.length} desc="정해진 요일마다 같은 요청을 자동으로 만들어요. 새 규칙은 요청 상세에서 [정기 배송으로 설정]을 눌러 만들어요." />
      <div aria-live="polite" className="mb-4 space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {!rules ? (error ? null : <Loading />) : rules.length === 0 ? (
        <Empty title="정기 배송이 없어요" desc="매주 같은 경로로 보낸다면 요청 상세에서 [정기 배송으로 설정]을 눌러 보세요." action={<Link to="/company/requests" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>내 요청 보기</Link>} />
      ) : (
        <ul className="space-y-3">
          {rules.map((r) => (
            <li key={r.recurringId} className="rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2.5">
                    <b className="text-[17px] font-bold text-slate-900">{r.templateTitle}</b>
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white px-2.5 text-[13px] font-semibold text-slate-700 ring-1 ring-slate-200">
                      <span className={`h-2 w-2 rounded-full ${DOT[r.status] ?? 'bg-slate-400'}`} aria-hidden="true" />{r.statusLabel}
                    </span>
                  </p>
                  <p className="mt-1.5 text-[15px] text-slate-700">
                    매주 <b className="font-semibold text-slate-900">{r.repeatDaysLabel}</b> <span className="tabular-nums">{r.pickupTime.slice(0, 5)}</span> 상차 · {r.vehicleCount}대
                  </p>
                  <p className="mt-0.5 text-[14px] text-slate-600">
                    <span className="tabular-nums">{fullDate(r.startDate)} ~ {fullDate(r.endDate)}</span>
                    {r.preferredDriverName && <> · 우선 기사 {r.preferredDriverName}</>}
                  </p>
                  <Link to={`/company/requests/${r.templateShipmentId}`} className={`mt-1.5 inline-block rounded text-[13px] font-semibold text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline ${FOCUS}`}>원본 요청 보기</Link>
                </div>
                <div className="flex gap-2">
                  {r.status === 'ACTIVE' && <Button variant="outline" className="h-10 px-4" onClick={() => act(r, pauseRecurring, '일시 중지했어요. 다시 시작하기 전까지 요청이 만들어지지 않아요.')} busy={busyId === r.recurringId}>일시 중지</Button>}
                  {r.status === 'PAUSED' && <Button className="h-10 px-4" onClick={() => act(r, resumeRecurring, '다시 시작했어요.', true)} busy={busyId === r.recurringId}>다시 시작</Button>}
                  {r.status !== 'ENDED' && <Button variant="outline" className="h-10 px-4 text-rose-700" onClick={() => onEnd(r)} disabled={busyId === r.recurringId}>종료</Button>}
                </div>
              </div>
              {/* P5-3 날짜 예외 (종료된 규칙은 못 정함) */}
              {r.status !== 'ENDED' && <RecurringExceptions rule={r} />}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
