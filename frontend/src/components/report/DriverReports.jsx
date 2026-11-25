import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Empty, Loading } from '../common/ui'
import { dateTime } from '../../utils/format'
import FilterBar from '../../pages/driver/trip-row/FilterBar'
import StatusBox from '../../pages/driver/trip-row/StatusBox'
import TripButton from '../../pages/driver/trip-row/TripButton'
import TripHead from '../../pages/driver/trip-row/TripHead'
import { BTN_PRIMARY } from '../../pages/driver/trip-row/tripStyle'

/*
 * 내 신고 · 제재 — 기사(DRIVER) 겉모양. 다른 기사 화면(요청 찾기 · 진행 중 · 운송 내역)과 같은 말투 · 모양 (작은모양_통일 규칙)
 *   머리 = TripHead, 탭 = FilterBar(kind="tab") [내가 낸 신고 n | 받은 제재 n], 판 = 1px 검정 네모, 상태 = StatusBox 5색, 버튼 48px, 글자 14px 이상
 * 데이터 · 불러오기 · 이의 제기는 pages/shared/ReportsPage 가 가지고 여기는 그리기만 (화주는 components/report/OfficeReports)
 * 기본 탭은 내가 낸 신고, 효력 중인 제재가 있으면 받은 제재. 효력 중이면 탭 위에 빨강 줄 (탭을 안 눌러도 알 수 있게)
 * 한 건 = 검정 판 하나: 머리(상태 + 이름 + 날짜) / 굵은 선 아래 내용 칸 / 결과 한 줄
 *   신고 상태: 접수 wait · 검토 중 go · 처리함 done · 기각 off / 제재: 효력 중 bad · 경고 기록 wait · 취소됨 · 기간 끝남 off
 */
const REPORT_TONE = { RECEIVED: 'wait', IN_REVIEW: 'go', ACTION_TAKEN: 'done', DISMISSED: 'off' }
const CARD = 'rounded-none border border-neutral-900 bg-white'
const WHAT = '공고 지원 · 배차 수락 · 정기 제안 수락'

export default function DriverReports({ reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog, onAppeal, noteOf }) {
  const active = (sanctions ?? []).filter((s) => s.active && !s.revoked)
  const suspension = active.filter((s) => s.sanctionType === 'SUSPENSION').sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)))[0]
  const [tab, setTab] = useState(null) // null = 아직 안 고름 → 효력 중 제재가 있으면 받은 제재
  const shown = tab ?? (active.length ? 'sanctions' : 'reports')

  return (
    <div className="break-keep">
      {appealDialog}
      <TripHead title="신고 · 제재" desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." />
      {loadingAll && <Loading tone="console" />}

      {active.length > 0 && (
        <p className="mt-4 border-l-4 border-red-700 bg-red-50 px-4 py-3 text-[16px] font-bold leading-6 text-red-800">
          {suspension ? <>일시 정지 중이에요 · <span className="tabular-nums">{dateTime(suspension.endsAt)}</span>까지. {WHAT}을 할 수 없어요.</> : '효력 중인 제재가 있어요. 받은 제재 탭에서 사유를 확인해 주세요.'}
        </p>
      )}

      {!loadingAll && (
        <>
          <FilterBar
            kind="tab"
            label="신고 · 제재 나눠 보기"
            idPrefix="drep"
            panelId="drep-panel"
            options={[{ value: 'reports', label: '내가 낸 신고', count: reports?.length }, { value: 'sanctions', label: '받은 제재', count: sanctions?.length }]}
            value={shown}
            onChange={setTab}
            className="mt-4"
          />
          <div id="drep-panel" role="tabpanel" aria-labelledby={`drep-${shown}`} className="mt-3 sm:mt-4">
            {shown === 'reports' ? (
              <>
                <Alert live tone="console" className="mb-3">{reportsError}</Alert>
                {reportsError && !reports && <div className="mb-3"><TripButton onClick={loadReports}>신고 다시 불러오기</TripButton></div>}
                {reports && (reports.length === 0 ? (
                  <Empty tone="console" title="낸 신고가 없어요" desc="운송 내역에서 운송을 펼치면 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요."
                    action={<Link to="/driver/history" className={BTN_PRIMARY}>운송 내역 보기</Link>} />
                ) : (
                  <ul className="space-y-3">{reports.map((r) => <ReportCard key={r.reportId} r={r} note={noteOf(r.status)} />)}</ul>
                ))}
              </>
            ) : (
              <>
                <Alert live tone="console" className="mb-3">{sanctionsError}</Alert>
                {sanctionsError && !sanctions && <div className="mb-3"><TripButton onClick={loadSanctions}>받은 제재 다시 불러오기</TripButton></div>}
                {sanctions && (sanctions.length === 0 ? (
                  <Empty tone="console" title="받은 제재가 없어요" desc="지금까지 받은 경고나 일시 정지가 없어요." />
                ) : (
                  <ul className="space-y-3">{sanctions.map((s) => <SanctionCard key={s.sanctionId} s={s} onAppeal={() => onAppeal(s)} />)}</ul>
                ))}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** 판 머리 한 줄: 상태 · 이름(크게) · 오른쪽 날짜 */
function Head({ tone, status, title, sub, right }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2.5">
          <StatusBox tone={tone}>{status}</StatusBox>
          <b className="text-[19px] font-black leading-7 text-neutral-900">{title}</b>
        </p>
        {sub && <p className="mt-1 text-[15px] font-semibold leading-[22px] tabular-nums text-neutral-600">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/** 내가 낸 신고 */
function ReportCard({ r, note }) {
  return (
    <li className={CARD}>
      <Head
        tone={REPORT_TONE[r.status] ?? 'off'}
        status={r.statusLabel}
        title={r.reasonLabel}
        sub={`${r.reportedName ? `${r.reportedName}님 · ` : ''}운송번호 ${r.shipmentId}`}
        right={<p className="text-[15px] font-semibold leading-[22px] tabular-nums text-neutral-600">{dateTime(r.createdAt)} 접수</p>}
      />
      {r.description && (
        <div className="border-t border-neutral-900 px-4 py-3 sm:px-5">
          <p className="text-[15px] font-bold leading-[22px] text-neutral-600">신고 내용</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[16px] font-semibold leading-6 text-neutral-900">{r.description}</p>
        </div>
      )}
      {note && (
        <p className="border-t border-neutral-300 bg-neutral-50 px-4 py-2.5 text-[16px] font-bold leading-6 text-neutral-900 sm:px-5">
          {note}
          {r.handledAt && <span className="ml-1.5 font-semibold tabular-nums text-neutral-600">({dateTime(r.handledAt)})</span>}
        </p>
      )}
    </li>
  )
}

/* 상태: 취소됨 > 효력 중 > 경고(기록) > 기간 끝남. 사유는 본인에게만 내려오는 글 */
function SanctionCard({ s, onAppeal }) {
  const state = s.revoked ? { text: '취소됨', tone: 'off' }
    : s.active ? { text: '효력 중', tone: 'bad' }
      : s.sanctionType === 'WARNING' ? { text: '경고 기록', tone: 'wait' } : { text: '기간 끝남', tone: 'off' }
  const live = s.active && !s.revoked
  return (
    <li className={`${CARD} ${live ? 'border-l-4 border-l-red-700' : ''}`}>
      <Head
        tone={state.tone}
        status={state.text}
        title={s.typeLabel}
        sub={`${dateTime(s.createdAt)} 받음`}
        right={s.canAppeal && <TripButton onClick={onAppeal}>이의 제기하기</TripButton>}
      />
      <dl className="grid border-t border-neutral-900 sm:grid-cols-[120px_minmax(0,1fr)]">
        <dt className="px-4 pt-3 text-[15px] font-bold leading-[22px] text-neutral-600 sm:border-r sm:border-neutral-300 sm:px-5 sm:py-3">사유</dt>
        <dd className="whitespace-pre-wrap break-words px-4 pb-3 pt-0.5 text-[16px] font-bold leading-6 text-neutral-900 sm:px-5 sm:py-3">{s.reason}</dd>
        {s.sanctionType === 'SUSPENSION' && (
          <>
            <dt className="border-t border-neutral-300 px-4 pt-3 text-[15px] font-bold leading-[22px] text-neutral-600 sm:border-r sm:px-5 sm:py-3">기간</dt>
            <dd className="px-4 pb-3 pt-0.5 text-[16px] font-bold leading-6 tabular-nums text-neutral-900 sm:border-t sm:border-neutral-300 sm:px-5 sm:py-3">{dateTime(s.startsAt)} ~ {dateTime(s.endsAt)}</dd>
          </>
        )}
      </dl>
      {s.sanctionType === 'SUSPENSION' && live && (
        <p className="border-t border-neutral-300 px-4 py-2.5 text-[16px] font-semibold leading-6 text-neutral-700 sm:px-5">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
      )}
      {s.appealText && (
        <div className="space-y-2 border-t border-neutral-900 px-4 py-3 text-[16px] leading-6 sm:px-5">
          <div className="border-l-4 border-neutral-400 pl-3">
            <p className="text-[15px] font-extrabold text-neutral-900">내 이의 제기 <span className="font-semibold tabular-nums text-neutral-600">{dateTime(s.appealedAt)}</span></p>
            <p className="whitespace-pre-wrap break-words font-semibold text-neutral-800">{s.appealText}</p>
          </div>
          {s.appealReply ? (
            <div className="border-l-4 border-neutral-900 bg-neutral-50 py-1 pl-3">
              <p className="text-[15px] font-extrabold text-neutral-900">관리자 답 <span className="font-semibold tabular-nums text-neutral-600">{dateTime(s.appealRepliedAt)}</span></p>
              <p className="whitespace-pre-wrap break-words font-semibold text-neutral-900">{s.appealReply}</p>
            </div>
          ) : (
            <p className="font-extrabold text-amber-800">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</p>
          )}
        </div>
      )}
    </li>
  )
}
