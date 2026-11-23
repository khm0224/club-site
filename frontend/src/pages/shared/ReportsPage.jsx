import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getMyReports, getMySanctions } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, LineIcon, Loading, PageHead } from '../../components/common/ui'
import AppealDialog from '../../components/report/AppealDialog'
import { useModal } from '../../components/report/useModal'
import OfficeReports from '../../components/report/OfficeReports'
import { dateTime } from '../../utils/format'

/*
 * 내 신고 · 제재 (화주 · 기사 공용, /company/reports · /driver/reports)
 * ① 받은 제재 (D-19): 있을 때만. 사유 · 기간 · 이의 제기 (제재 1건에 한 번) · 관리자 답
 * ② 내가 낸 신고 (D-17): 처리 상황
 * 내가 신고당한 건은 여기 없음 — 서버가 내려 주지 않고, 처리되기 전에는 본인이 알 수도 없음.
 * 두 목록은 따로 불러와서 한쪽이 실패해도 다른 쪽은 보임
 * 화주(role COMPANY)는 사무용 겉모양(components/report/OfficeReports). 기사는 이 파일 아래 기본 화면 그대로 (데이터 · 동작은 같이 씀)
 */
const FLAG = 'M5 21V4M5 4h11l-2 4 2 4H5'

// 신고 상태 → 점 색 · 한 줄 설명 (서버 statusLabel 은 접수 · 검토 중 · 처리함 · 기각)
const STATUS = {
  RECEIVED: { dot: 'bg-amber-500', note: '접수됐어요. 관리자가 곧 확인해요.' },
  IN_REVIEW: { dot: 'bg-indigo-500', note: '관리자가 확인하는 중이에요.' },
  ACTION_TAKEN: { dot: 'bg-emerald-500', note: '확인을 마치고 필요한 조치를 했어요.' },
  DISMISSED: { dot: 'bg-slate-400', note: '확인했지만 조치하지 않았어요.' },
}

export default function ReportsPage() {
  const role = useSelector((s) => s.user?.userType)
  const [reports, setReports] = useState(null)
  const [sanctions, setSanctions] = useState(null)
  const [reportsError, setReportsError] = useState('')
  const [sanctionsError, setSanctionsError] = useState('')
  const [askAppeal, appealDialog] = useModal(AppealDialog)

  const loadReports = useCallback(async () => {
    try {
      const res = await getMyReports()
      setReports(res.data)
      setReportsError('')
    } catch (err) {
      setReportsError(errorMessage(err))
    }
  }, [])
  const loadSanctions = useCallback(async () => {
    try {
      const res = await getMySanctions()
      setSanctions(res.data)
      setSanctionsError('')
    } catch (err) {
      setSanctionsError(errorMessage(err))
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(() => { loadReports(); loadSanctions() })
  }, [loadReports, loadSanctions])

  // skin: 화주 사무용 판 (AppealDialog skin="office"). 기사는 넘기지 않음 → 기본 판 그대로
  const onAppeal = async (s, skin) => {
    const res = await askAppeal(skin ? { sanction: s, skin } : { sanction: s })
    if (res) await loadSanctions()
  }

  const where = role === 'DRIVER' ? '운송 내역에서 운송을 펼치면' : '요청 상세 화면에서'
  const loadingAll = !reports && !sanctions && !reportsError && !sanctionsError

  // 화주만 사무용 겉모양. 기사 화면은 아래 기본 그대로
  if (role === 'COMPANY') {
    return (
      <OfficeReports {...{ reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog }}
        onAppeal={(s) => onAppeal(s, 'office')} noteOf={(status) => STATUS[status]?.note ?? ''} />
    )
  }

  return (
    <>
      {appealDialog}
      <PageHead icon={<LineIcon d={FLAG} />} tile="bg-rose-100 text-rose-700" group={role === 'DRIVER' ? '내 정보' : '계정'} title="신고 · 제재"
        desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." />
      {loadingAll && <Loading />}

      {/* ① 받은 제재: 없으면 이 칸 자체를 그리지 않음 (제재가 없는 대부분의 사람에게 겁을 주지 않게) */}
      <Alert live className="mb-4">{sanctionsError}</Alert>
      {sanctionsError && !sanctions && <Button variant="outline" className="mb-4" onClick={loadSanctions}>받은 제재 다시 불러오기</Button>}
      {sanctions?.length > 0 && (
        <section aria-labelledby="my-sanctions-h" className="mb-8">
          <h2 id="my-sanctions-h" className="mb-3 text-[17px] font-bold text-slate-900">받은 제재</h2>
          <ul className="space-y-3">
            {sanctions.map((s) => <SanctionCard key={s.sanctionId} s={s} onAppeal={() => onAppeal(s)} />)}
          </ul>
        </section>
      )}

      {/* ② 내가 낸 신고 */}
      <Alert live className="mb-4">{reportsError}</Alert>
      {reportsError && !reports && <Button variant="outline" className="mb-4" onClick={loadReports}>신고 다시 불러오기</Button>}
      {reports && (
        <section aria-labelledby="my-reports-h">
          <h2 id="my-reports-h" className="mb-3 text-[17px] font-bold text-slate-900">내가 낸 신고</h2>
          {reports.length === 0 ? (
            <Empty title="낸 신고가 없어요" desc={`${where} 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요.`} />
          ) : (
            <ul className="space-y-3">
              {reports.map((r) => {
                const s = STATUS[r.status] ?? { dot: 'bg-slate-400', note: '' }
                return (
                  <li key={r.reportId} className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-[13.5px] font-semibold leading-none text-slate-800">
                          <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />
                          {r.statusLabel}
                        </span>
                        <p className="mt-2 text-[16px] font-semibold text-slate-900">{r.reasonLabel}</p>
                        <p className="text-[13px] text-slate-600">
                          {r.reportedName ? `${r.reportedName}님 · ` : ''}
                          {role === 'COMPANY'
                            ? <Link to={`/company/requests/${r.shipmentId}`} className={`rounded underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>운송번호 {r.shipmentId}</Link>
                            : <>운송번호 {r.shipmentId}</>}
                        </p>
                      </div>
                      <p className="text-[13px] tabular-nums text-slate-600">{dateTime(r.createdAt)} 접수</p>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-800">{r.description}</p>
                    <p className="mt-2 text-[14px] text-slate-700">
                      {s.note}
                      {r.handledAt && <span className="ml-1.5 tabular-nums text-slate-600">({dateTime(r.handledAt)})</span>}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

/* 상태: 취소됨 > 효력 중 > 경고(기록) > 기간 끝남. 사유는 본인에게만 내려오는 글 */
function SanctionCard({ s, onAppeal }) {
  const state = s.revoked ? { text: '취소됨', cls: 'text-slate-600' }
    : s.active ? { text: '효력 중', cls: 'font-bold text-rose-700' }
      : s.sanctionType === 'WARNING' ? { text: '경고 기록', cls: 'text-slate-600' } : { text: '기간 끝남', cls: 'text-slate-600' }
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-bold text-slate-900">{s.typeLabel} <span className={`ml-1 text-[14px] ${state.cls}`}>{state.text}</span></p>
          <p className="text-[13px] tabular-nums text-slate-600">
            {dateTime(s.createdAt)} 받음
            {s.sanctionType === 'SUSPENSION' && ` · ${dateTime(s.startsAt)} ~ ${dateTime(s.endsAt)}`}
          </p>
        </div>
        {s.canAppeal && <Button variant="outline" onClick={onAppeal}>이의 제기하기</Button>}
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-rose-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-900">
        <span className="block text-[13px] font-semibold text-rose-800">사유</span>{s.reason}
      </p>
      {s.sanctionType === 'SUSPENSION' && s.active && (
        <p className="mt-2 text-[14px] text-slate-700">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
      )}
      {s.appealText && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-[14px]">
          <p className="whitespace-pre-wrap break-words"><b className="font-semibold text-slate-900">내 이의 제기</b> <span className="tabular-nums text-slate-600">{dateTime(s.appealedAt)}</span><br />{s.appealText}</p>
          {s.appealReply
            ? <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2.5"><b className="font-semibold text-slate-900">관리자 답</b> <span className="tabular-nums text-slate-600">{dateTime(s.appealRepliedAt)}</span><br />{s.appealReply}</p>
            : <p className="font-semibold text-amber-700">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</p>}
        </div>
      )}
    </li>
  )
}
