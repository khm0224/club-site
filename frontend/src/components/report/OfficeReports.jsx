import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, FOCUS, Loading, Tabs } from '../common/ui'
import { CARD, ENTER, enterDelay, officeBtn } from '../company/office'
import { Notice, OfficeHead, OfficeIcon } from '../company/OfficeParts'
import { dateTime } from '../../utils/format'

/*
 * 내 신고 · 제재 — 화주 · 기사 같이 씀 (role: 기사는 운송번호 링크 대신 글자, 빈 칸에 [운송 내역 보기]). 데이터 · 불러오기 · 이의 제기는 pages/shared/ReportsPage 가 가지고 여기는 그리기만
 * 탭 두 개로 나눔: [내가 낸 신고 n] [받은 제재 n]. 기본은 내가 낸 신고, 효력 중인 제재가 있으면 받은 제재
 *   효력 중 제재가 있으면 탭 위에 빨강 안내 한 줄은 늘 보임 (탭을 안 눌러도 알 수 있게)
 * 신고 · 제재 한 건 = 따로 떨어진 카드 + 왼쪽 4px 상태색 막대 + 색 칩(점 + 글자)
 *   신고: 접수 주황 · 검토 중 파랑 · 처리함 초록 · 기각 회색. 사유(크게) / 대상 · 운송번호 · 접수 시각 / "신고 내용" 인용 칸 / 아래 결과 줄
 *   제재: 효력 중 빨강 · 경고 기록 주황 · 취소됨 · 기간 끝남 회색. 사유 · 받은 날 · 기간 / 이의 제기 → 관리자 답 대화 칸
 * 두 목록은 따로: 한쪽 오류는 그 탭 안에서만 + [다시 불러오기]
 */
const WHAT = { COMPANY: '새 운송 요청 · 정기 배송 만들기 · 지원자 선정', DRIVER: '공고 지원 · 배차 수락 · 정기 제안 수락' }
const REPORT_TONE = {
  RECEIVED: { bar: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600', icon: 'clock' },
  IN_REVIEW: { bar: 'bg-blue-500', chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600', icon: 'search' },
  ACTION_TAKEN: { bar: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-600', icon: 'check' },
  DISMISSED: { bar: 'bg-gray-300', chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400', icon: 'x' },
}
const SANCTION_TONE = {
  live: { bar: 'bg-red-500', chip: 'bg-red-50 text-red-700', dot: 'bg-red-600' },
  warn: { bar: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
  off: { bar: 'bg-gray-300', chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
}
function Chip({ tone, children }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[14px] font-semibold ${tone.chip}`}>
      <span className={`h-2 w-2 rounded-full ${tone.dot}`} aria-hidden="true" />{children}
    </span>
  )
}

/** 다시 불러오기 (누르는 동안 "불러오는 중…") */
function RetryButton({ onRetry, children }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : run} className={officeBtn('outline')}>{busy ? '불러오는 중…' : children}</button>
}

export default function OfficeReports({ role = 'COMPANY', reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog, onAppeal, noteOf }) {
  // 효력 중 제재 → 탭 위 빨강 안내. 일시 정지는 가장 늦게 끝나는 것의 끝 시각을 같이 (맨 위 정지 띠와 같은 문구)
  const active = (sanctions ?? []).filter((s) => s.active && !s.revoked)
  const suspension = active.filter((s) => s.sanctionType === 'SUSPENSION').sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)))[0]
  const [tab, setTab] = useState(null) // null = 아직 안 고름 → 효력 중 제재가 있으면 받은 제재, 아니면 내가 낸 신고
  const shown = tab ?? (active.length ? 'sanctions' : 'reports')
  const items = [
    { value: 'reports', label: '내가 낸 신고', count: reports?.length },
    { value: 'sanctions', label: '받은 제재', count: sanctions?.length },
  ]
  return (
    <>
      {appealDialog}
      <OfficeHead title="신고 · 제재" desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." className={ENTER} style={enterDelay(0)} />
      {loadingAll && <Loading />}

      {active.length > 0 && (
        <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
          {suspension
            ? <Notice tone="error" detail={`${WHAT[role] ?? WHAT.COMPANY}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.`}><b className="font-bold">일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</b></Notice>
            : <Notice tone="error"><b className="font-bold">효력 중인 제재가 있어요.</b> 받은 제재 탭에서 사유를 확인해 주세요.</Notice>}
        </div>
      )}

      {!loadingAll && (
        <div className={`mt-4 ${ENTER}`} style={enterDelay(2)}>
          <Tabs label="신고 · 제재 나눠 보기" idPrefix="rep" panelId="rep-panel" value={shown} onChange={setTab} items={items} />
          <div id="rep-panel" role="tabpanel" aria-labelledby={`rep-${shown}`} className="@container">
            {shown === 'reports' ? (
              <>
                <div aria-live="polite">
                  {reportsError && <Notice tone="error" className="mb-3" action={!reports && <RetryButton onRetry={loadReports}>신고 다시 불러오기</RetryButton>}>{reportsError}</Notice>}
                </div>
                {reports && (reports.length === 0 ? (
                  <div className={CARD}>
                    <Empty bare title="낸 신고가 없어요" desc={`${role === 'DRIVER' ? '운송 내역에서 운송을 펼치면' : '요청 상세 화면에서'} 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요.`}
                      action={role === 'DRIVER' && <Link to="/driver/history" className={officeBtn('outline')}>운송 내역 보기</Link>} />
                  </div>
                ) : (
                  <ul className="grid gap-3">{reports.map((r) => <ReportCard key={r.reportId} r={r} note={noteOf(r.status)} linkable={role === 'COMPANY'} />)}</ul>
                ))}
              </>
            ) : (
              <>
                <div aria-live="polite">
                  {sanctionsError && <Notice tone="error" className="mb-3" action={!sanctions && <RetryButton onRetry={loadSanctions}>받은 제재 다시 불러오기</RetryButton>}>{sanctionsError}</Notice>}
                </div>
                {sanctions && (sanctions.length === 0 ? (
                  <div className={CARD}><Empty bare title="받은 제재가 없어요" desc="지금까지 받은 경고나 일시 정지가 없어요." /></div>
                ) : (
                  <ul className="grid gap-3">{sanctions.map((s) => <SanctionCard key={s.sanctionId} s={s} onAppeal={() => onAppeal(s)} />)}</ul>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** 내가 낸 신고 카드 */
function ReportCard({ r, note, linkable }) {
  const tone = REPORT_TONE[r.status] ?? REPORT_TONE.DISMISSED
  return (
    <li className={`relative overflow-hidden ${CARD}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} />
      <div className="py-4 pl-6 pr-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-[18px] font-bold leading-7 text-gray-900">{r.reasonLabel}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[15px] leading-6 text-gray-700">
              {r.reportedName && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-gray-200 text-[14px] font-bold text-gray-700">{r.reportedName.slice(0, 1)}</span><span className="font-semibold text-gray-900">{r.reportedName}님</span></span>}
              {r.reportedName && <span aria-hidden="true" className="text-gray-300">|</span>}
              {linkable
                ? <Link to={`/company/requests/${r.shipmentId}`} className={`inline-flex min-h-10 items-center gap-0.5 rounded font-semibold text-indigo-700 hover:underline hover:underline-offset-4 ${FOCUS}`}>운송번호 {r.shipmentId}<OfficeIcon name="right" size={16} /></Link>
                : <span className="inline-flex min-h-10 items-center font-semibold tabular-nums text-gray-800">운송번호 {r.shipmentId}</span>}
              <span aria-hidden="true" className="text-gray-300">|</span>
              <span className="text-[14px] tabular-nums text-gray-600">{dateTime(r.createdAt)} 접수</span>
            </p>
          </div>
          <Chip tone={tone}><span className="sr-only">처리 상태 </span>{r.statusLabel}</Chip>
        </div>
        {r.description && (
          <div className="mt-3 rounded-lg bg-gray-50 px-4 py-3">
            <p className="text-[14px] font-semibold text-gray-600">신고 내용</p>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-900">{r.description}</p>
          </div>
        )}
        {note && (
          <p className="mt-3 flex items-start gap-2 text-[15px] leading-6 text-gray-800">
            <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${tone.chip}`} aria-hidden="true"><OfficeIcon name={tone.icon} size={13} /></span>
            <span>{note}{r.handledAt && <span className="ml-1.5 tabular-nums text-gray-600">({dateTime(r.handledAt)})</span>}</span>
          </p>
        )}
      </div>
    </li>
  )
}

/* 상태: 취소됨 > 효력 중 > 경고(기록) > 기간 끝남. 사유는 본인에게만 내려오는 글 */
function SanctionCard({ s, onAppeal }) {
  const state = s.revoked ? '취소됨' : s.active ? '효력 중' : s.sanctionType === 'WARNING' ? '경고 기록' : '기간 끝남'
  const live = s.active && !s.revoked
  const tone = live ? SANCTION_TONE.live : !s.revoked && s.sanctionType === 'WARNING' ? SANCTION_TONE.warn : SANCTION_TONE.off
  return (
    <li className={`relative overflow-hidden ${CARD}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} />
      <div className="py-4 pl-6 pr-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex flex-wrap items-center gap-2.5 text-[18px] font-bold leading-7 text-gray-900">
            {s.typeLabel}
            <Chip tone={tone}>{state}</Chip>
          </p>
          {s.canAppeal && <button type="button" onClick={onAppeal} className={officeBtn('outline')}>이의 제기하기</button>}
        </div>
        <div className="@container">
          <dl className="mt-2 grid gap-x-6 gap-y-2 rounded-lg bg-gray-50 px-4 py-3 @min-[560px]:grid-cols-[auto_minmax(0,1fr)]">
            <Row label="사유"><span className="whitespace-pre-wrap break-words font-semibold">{s.reason}</span></Row>
            <Row label="받은 날"><span className="tabular-nums">{dateTime(s.createdAt)}</span></Row>
            {s.sanctionType === 'SUSPENSION' && <Row label="기간"><span className="tabular-nums">{dateTime(s.startsAt)} ~ {dateTime(s.endsAt)}</span></Row>}
          </dl>
        </div>
        {s.sanctionType === 'SUSPENSION' && live && (
          <p className="mt-2 text-[15px] leading-6 text-gray-700">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
        )}
        {s.appealText && (
          <div className="mt-3 grid gap-2 text-[15px] leading-6">
            <div className="rounded-lg border border-gray-200 px-4 py-3">
              <p className="text-[14px] font-semibold text-gray-700">내 이의 제기 <span className="ml-1 font-normal tabular-nums text-gray-600">{dateTime(s.appealedAt)}</span></p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-gray-900">{s.appealText}</p>
            </div>
            {s.appealReply ? (
              <div className="rounded-lg bg-indigo-50 px-4 py-3 sm:ml-8">
                <p className="text-[14px] font-semibold text-indigo-800">관리자 답 <span className="ml-1 font-normal tabular-nums text-indigo-800/80">{dateTime(s.appealRepliedAt)}</span></p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-gray-900">{s.appealReply}</p>
              </div>
            ) : (
              <Notice icon="clock">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</Notice>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

/** 이름표 · 값 한 줄 (판 폭 560 이상이면 한 줄) */
function Row({ label, children }) {
  return (
    <>
      <dt className="text-[14px] font-medium leading-6 text-gray-600">{label}</dt>
      <dd className="min-w-0 text-[15px] leading-6 text-gray-900">{children}</dd>
    </>
  )
}
