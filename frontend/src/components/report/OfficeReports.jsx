import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, FOCUS, Loading } from '../common/ui'
import { CARD, ENTER, enterDelay, officeBtn } from '../company/office'
import { NeutralChip, Notice, OfficeHead } from '../company/OfficeParts'
import { dateTime } from '../../utils/format'

/*
 * 내 신고 · 제재 — 화주(COMPANY) 사무용 겉모양. 데이터 · 불러오기 · 이의 제기는 pages/shared/ReportsPage 가 가지고 여기는 그리기만
 * ① 받은 제재 (있거나 불러오기 실패일 때만): 효력 중이면 판 맨 위 빨강 안내 · 한 건마다 종류 + 상태 · 사유 · 받은 날 · 기간 · [이의 제기하기] · 내 이의 제기 · 관리자 답
 * ② 내가 낸 신고: [상태 | 사유 · 대상 · 운송번호 | 접수] + 신고 글 · 상태 설명 한 줄 (판 폭 720 미만은 쌓기)
 * 상태 칩은 회색 하나 (운송 6색은 운송에만). 빨강은 효력 중인 제재에만
 * 두 목록은 따로: 한쪽 오류는 그 판 안에서만 + [다시 불러오기]
 */
const WHAT_COMPANY = '새 운송 요청 · 정기 배송 만들기 · 지원자 선정'
const CHIP_RED = 'inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-md bg-red-50 px-2 text-[14px] font-semibold leading-5 text-red-700'
const REPORT_COLS = '@min-[720px]:grid-cols-[112px_minmax(0,1fr)_176px]'

/** 다시 불러오기 (누르는 동안 "불러오는 중…") */
function RetryButton({ onRetry, children }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : run} className={officeBtn('outline')}>{busy ? '불러오는 중…' : children}</button>
}

/** 판 머리: 제목 + 건수 */
function SectionHead({ id, title, count }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3">
      <h2 id={id} className="text-[16px] font-bold leading-6 text-gray-900">{title}</h2>
      {count != null && <span className="text-[15px] font-semibold tabular-nums text-gray-600">{count}건</span>}
    </div>
  )
}

export default function OfficeReports({ reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog, onAppeal, noteOf }) {
  // 효력 중 제재 → 판 맨 위 빨강 안내. 일시 정지는 가장 늦게 끝나는 것의 끝 시각을 같이 (맨 위 정지 띠와 같은 문구)
  const active = (sanctions ?? []).filter((s) => s.active && !s.revoked)
  const suspension = active.filter((s) => s.sanctionType === 'SUSPENSION').sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)))[0]
  return (
    <>
      {appealDialog}
      <OfficeHead title="신고 · 제재" desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." className={ENTER} style={enterDelay(0)} />
      {loadingAll && <Loading />}

      {/* ① 받은 제재: 없으면 판 자체를 그리지 않음 (제재가 없는 대부분의 사람에게 겁을 주지 않게) */}
      {(sanctions?.length > 0 || sanctionsError) && (
        <section aria-labelledby="my-sanctions-h" className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(1)}>
          <SectionHead id="my-sanctions-h" title="받은 제재" count={sanctions?.length} />
          <div aria-live="polite">
            {sanctionsError && (
              <div className="px-5 pt-4">
                <Notice tone="error" action={!sanctions && <RetryButton onRetry={loadSanctions}>받은 제재 다시 불러오기</RetryButton>}>{sanctionsError}</Notice>
              </div>
            )}
          </div>
          {active.length > 0 && (
            <div className="px-5 pt-4">
              {suspension
                ? <Notice tone="error" detail={`${WHAT_COMPANY}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.`}><b className="font-bold">일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</b></Notice>
                : <Notice tone="error"><b className="font-bold">효력 중인 제재가 있어요.</b> 아래에서 사유를 확인해 주세요.</Notice>}
            </div>
          )}
          {sanctions?.length > 0 && (
            <ul className="mt-1 divide-y divide-gray-100">
              {sanctions.map((s) => <SanctionRow key={s.sanctionId} s={s} onAppeal={() => onAppeal(s)} />)}
            </ul>
          )}
        </section>
      )}

      {/* ② 내가 낸 신고 */}
      {(reports || reportsError) && (
        <section aria-labelledby="my-reports-h" className={`mt-5 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(2)}>
          <SectionHead id="my-reports-h" title="내가 낸 신고" count={reports?.length} />
          <div aria-live="polite">
            {reportsError && (
              <div className="px-5 pt-4">
                <Notice tone="error" action={!reports && <RetryButton onRetry={loadReports}>신고 다시 불러오기</RetryButton>}>{reportsError}</Notice>
              </div>
            )}
          </div>
          {reports && (reports.length === 0 ? (
            <Empty bare title="낸 신고가 없어요" desc="요청 상세 화면에서 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요." />
          ) : (
            <div className="@container">
              <div aria-hidden="true" className={`hidden h-10 items-center gap-x-4 border-b border-gray-200 bg-gray-50 px-5 text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${REPORT_COLS}`}>
                <span>상태</span><span>사유 · 대상</span><span className="text-right">접수</span>
              </div>
              <ul className="divide-y divide-gray-100">
                {reports.map((r) => <ReportRow key={r.reportId} r={r} note={noteOf(r.status)} />)}
              </ul>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

/** 내가 낸 신고 한 줄. 720 미만: [사유 · 대상 | 상태] 다음 줄에 접수 · 글 · 설명 */
function ReportRow({ r, note }) {
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 px-5 py-3.5 @min-[720px]:gap-y-2 ${REPORT_COLS}`}>
      <p className="order-2 justify-self-end @min-[720px]:order-none @min-[720px]:justify-self-start"><span className="sr-only">처리 상태 </span><NeutralChip>{r.statusLabel}</NeutralChip></p>
      <div className="order-1 min-w-0 @min-[720px]:order-none">
        <p className="text-[16px] font-semibold leading-6 text-gray-900">{r.reasonLabel}</p>
        <p className="text-[15px] leading-6 text-gray-700">
          {r.reportedName ? `${r.reportedName}님 · ` : ''}
          <Link to={`/company/requests/${r.shipmentId}`} className={`inline-flex min-h-10 items-center rounded underline underline-offset-4 hover:text-gray-900 ${FOCUS}`}>운송번호 {r.shipmentId}</Link>
        </p>
      </div>
      <p className="order-3 col-span-2 text-[14px] leading-5 tabular-nums text-gray-600 @min-[720px]:order-none @min-[720px]:col-span-1 @min-[720px]:pt-0.5 @min-[720px]:text-right">{dateTime(r.createdAt)} 접수</p>
      <p className="order-4 col-span-2 whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-800 @min-[720px]:col-start-2">{r.description}</p>
      {note && (
        <p className="order-5 col-span-2 text-[15px] leading-6 text-gray-700 @min-[720px]:col-start-2">
          {note}
          {r.handledAt && <span className="ml-1.5 tabular-nums text-gray-600">({dateTime(r.handledAt)})</span>}
        </p>
      )}
    </li>
  )
}

/* 상태: 취소됨 > 효력 중 > 경고(기록) > 기간 끝남. 사유는 본인에게만 내려오는 글 */
function SanctionRow({ s, onAppeal }) {
  const state = s.revoked ? '취소됨' : s.active ? '효력 중' : s.sanctionType === 'WARNING' ? '경고 기록' : '기간 끝남'
  const live = s.active && !s.revoked
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex flex-wrap items-center gap-2 text-[16px] font-bold leading-6 text-gray-900">
          {s.typeLabel}
          {live ? <span className={CHIP_RED}>{state}</span> : <NeutralChip>{state}</NeutralChip>}
        </p>
        {s.canAppeal && <button type="button" onClick={onAppeal} className={officeBtn('outline')}>이의 제기하기</button>}
      </div>
      <div className="@container">
        <dl className="mt-1 divide-y divide-gray-100">
          <Row label="사유"><span className="whitespace-pre-wrap break-words">{s.reason}</span></Row>
          <Row label="받은 날"><span className="tabular-nums">{dateTime(s.createdAt)}</span></Row>
          {s.sanctionType === 'SUSPENSION' && <Row label="기간"><span className="tabular-nums">{dateTime(s.startsAt)} ~ {dateTime(s.endsAt)}</span></Row>}
        </dl>
      </div>
      {s.sanctionType === 'SUSPENSION' && live && (
        <p className="mt-1 text-[15px] leading-6 text-gray-700">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
      )}
      {s.appealText && (
        <div className="mt-3 space-y-3 border-t border-gray-100 pt-3 text-[15px] leading-6">
          <div>
            <p className="font-semibold text-gray-900">내 이의 제기 <span className="ml-1 text-[14px] font-normal tabular-nums text-gray-600">{dateTime(s.appealedAt)}</span></p>
            <p className="whitespace-pre-wrap break-words text-gray-800">{s.appealText}</p>
          </div>
          {s.appealReply ? (
            <div>
              <p className="font-semibold text-gray-900">관리자 답 <span className="ml-1 text-[14px] font-normal tabular-nums text-gray-600">{dateTime(s.appealRepliedAt)}</span></p>
              <p className="whitespace-pre-wrap break-words text-gray-800">{s.appealReply}</p>
            </div>
          ) : (
            <Notice icon="clock">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</Notice>
          )}
        </div>
      )}
    </li>
  )
}

/** 이름표 · 값 한 줄 (판 폭 560 이상이면 한 줄) */
function Row({ label, children }) {
  return (
    <div className="grid gap-0.5 py-2.5 @min-[560px]:grid-cols-[112px_minmax(0,1fr)] @min-[560px]:gap-4">
      <dt className="text-[14px] font-medium leading-6 text-gray-600">{label}</dt>
      <dd className="min-w-0 text-[15px] leading-6 text-gray-900">{children}</dd>
    </div>
  )
}
