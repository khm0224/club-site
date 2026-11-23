import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getMyReports, getMySanctions } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, Loading } from '../../components/common/ui'
import AppealDialog from '../../components/report/AppealDialog'
import { useModal } from '../../components/report/useModal'
import OfficeReports from '../../components/report/OfficeReports'
import { dateTime, num } from '../../utils/format'
import StatusBox from '../driver/trip-row/StatusBox'
import TripButton from '../driver/trip-row/TripButton'
import TripHead from '../driver/trip-row/TripHead'
import { BTN_PRIMARY } from '../driver/trip-row/tripStyle'

/*
 * 내 신고 · 제재 (화주 · 기사 공용, /company/reports · /driver/reports)
 * ① 받은 제재 (D-19): 있을 때만. 사유 · 기간 · 이의 제기 (제재 1건에 한 번) · 관리자 답
 * ② 내가 낸 신고 (D-17): 처리 상황
 * 내가 신고당한 건은 여기 없음 — 서버가 내려 주지 않고, 처리되기 전에는 본인이 알 수도 없음.
 * 두 목록은 따로 불러와서 한쪽이 실패해도 다른 쪽은 보임
 * 화주(role COMPANY)는 사무용 겉모양(components/report/OfficeReports). 기사는 이 파일 아래 화면 (데이터 · 동작은 같이 씀)
 * 기사 모양 (작은모양_통일 규칙): 운송 화면 머리(TripHead) · 1px 검정 판 · 상태 = StatusBox 5색 · 버튼 48px · 글자 14px 이상
 *   신고 상태: 접수 wait · 검토 중 go · 처리함 done · 기각 off / 제재: 효력 중 bad · 경고 기록 wait · 취소됨 · 기간 끝남 off
 *   낸 신고가 없으면 빈 판 + [운송 내역 보기] (신고는 운송 내역에서 함)
 */
const REPORT_TONE = { RECEIVED: 'wait', IN_REVIEW: 'go', ACTION_TAKEN: 'done', DISMISSED: 'off' }
const CARD = 'rounded-none border border-neutral-900 bg-white px-4 py-4 sm:px-5'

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
    <div className="break-keep">
      {appealDialog}
      <TripHead title="신고 · 제재" desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." />
      {loadingAll && <Loading tone="console" />}

      {/* ① 받은 제재: 없으면 이 칸 자체를 그리지 않음 (제재가 없는 대부분의 사람에게 겁을 주지 않게) */}
      <Alert live tone="console" className="mt-4">{sanctionsError}</Alert>
      {sanctionsError && !sanctions && <div className="mt-3"><TripButton onClick={loadSanctions}>받은 제재 다시 불러오기</TripButton></div>}
      {sanctions?.length > 0 && (
        <section aria-labelledby="my-sanctions-h" className="mt-5">
          <h2 id="my-sanctions-h" className="flex items-baseline gap-2 text-[20px] font-black leading-7 text-neutral-900">
            받은 제재 <span className="text-[16px] font-extrabold tabular-nums text-neutral-600">{num(sanctions.length)}건</span>
          </h2>
          <ul className="mt-2.5 space-y-3">
            {sanctions.map((s) => <SanctionCard key={s.sanctionId} s={s} onAppeal={() => onAppeal(s)} />)}
          </ul>
        </section>
      )}

      {/* ② 내가 낸 신고 */}
      <Alert live tone="console" className="mt-4">{reportsError}</Alert>
      {reportsError && !reports && <div className="mt-3"><TripButton onClick={loadReports}>신고 다시 불러오기</TripButton></div>}
      {reports && (
        <section aria-labelledby="my-reports-h" className="mt-6">
          <h2 id="my-reports-h" className="flex items-baseline gap-2 text-[20px] font-black leading-7 text-neutral-900">
            내가 낸 신고 {reports.length > 0 && <span className="text-[16px] font-extrabold tabular-nums text-neutral-600">{num(reports.length)}건</span>}
          </h2>
          {reports.length === 0 ? (
            <div className="mt-2.5">
              <Empty tone="console" title="낸 신고가 없어요" desc={`${where} 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요.`}
                action={role === 'DRIVER' && <Link to="/driver/history" className={BTN_PRIMARY}>운송 내역 보기</Link>} />
            </div>
          ) : (
            <ul className="mt-2.5 space-y-3">
              {reports.map((r) => (
                <li key={r.reportId} className={CARD}>
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <StatusBox tone={REPORT_TONE[r.status] ?? 'off'}>{r.statusLabel}</StatusBox>
                      <p className="mt-2 text-[18px] font-black leading-7 text-neutral-900">{r.reasonLabel}</p>
                      <p className="text-[15px] font-semibold leading-[22px] text-neutral-600">
                        {r.reportedName ? `${r.reportedName}님 · ` : ''}
                        {role === 'COMPANY'
                          ? <Link to={`/company/requests/${r.shipmentId}`} className={`rounded underline underline-offset-4 hover:text-neutral-900 ${FOCUS}`}>운송번호 {r.shipmentId}</Link>
                          : <>운송번호 {r.shipmentId}</>}
                      </p>
                    </div>
                    <p className="text-[15px] font-semibold leading-[22px] tabular-nums text-neutral-600">{dateTime(r.createdAt)} 접수</p>
                  </div>
                  <p className="mt-3 text-[15px] font-bold leading-[22px] text-neutral-600">신고 내용</p>
                  <p className="whitespace-pre-wrap break-words text-[16px] font-semibold leading-6 text-neutral-900">{r.description}</p>
                  <p className="mt-2 text-[16px] font-bold leading-6 text-neutral-900">
                    {STATUS[r.status]?.note ?? ''}
                    {r.handledAt && <span className="ml-1.5 font-semibold tabular-nums text-neutral-600">({dateTime(r.handledAt)})</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

/* 상태: 취소됨 > 효력 중 > 경고(기록) > 기간 끝남. 사유는 본인에게만 내려오는 글 */
function SanctionCard({ s, onAppeal }) {
  const state = s.revoked ? { text: '취소됨', tone: 'off' }
    : s.active ? { text: '효력 중', tone: 'bad' }
      : s.sanctionType === 'WARNING' ? { text: '경고 기록', tone: 'wait' } : { text: '기간 끝남', tone: 'off' }
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[18px] font-black leading-7 text-neutral-900">{s.typeLabel} <StatusBox tone={state.tone}>{state.text}</StatusBox></p>
          <p className="mt-1 text-[15px] font-semibold leading-[22px] tabular-nums text-neutral-600">
            {dateTime(s.createdAt)} 받음
            {s.sanctionType === 'SUSPENSION' && ` · ${dateTime(s.startsAt)} ~ ${dateTime(s.endsAt)}`}
          </p>
        </div>
        {s.canAppeal && <TripButton onClick={onAppeal}>이의 제기하기</TripButton>}
      </div>
      <div className="mt-3">
        <p className="text-[15px] font-extrabold leading-[22px] text-red-700">사유</p>
        <p className="whitespace-pre-wrap break-words text-[16px] font-semibold leading-6 text-neutral-900">{s.reason}</p>
      </div>
      {s.sanctionType === 'SUSPENSION' && s.active && (
        <p className="mt-2 text-[16px] font-semibold leading-6 text-neutral-700">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
      )}
      {s.appealText && (
        <div className="mt-3 space-y-2 border-t border-neutral-300 pt-3 text-[16px] leading-6">
          <p className="whitespace-pre-wrap break-words font-semibold text-neutral-800"><b className="font-extrabold text-neutral-900">내 이의 제기</b> <span className="tabular-nums text-neutral-600">{dateTime(s.appealedAt)}</span><br />{s.appealText}</p>
          {s.appealReply
            ? <p className="whitespace-pre-wrap break-words font-semibold text-neutral-900"><b className="font-extrabold">관리자 답</b> <span className="tabular-nums text-neutral-600">{dateTime(s.appealRepliedAt)}</span><br />{s.appealReply}</p>
            : <p className="font-extrabold text-amber-800">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</p>}
        </div>
      )}
    </li>
  )
}
