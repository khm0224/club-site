import { Alert, FOCUS } from '../../common/ui'
import DriverAvatar from '../../common/DriverAvatar'
import ReportCard from '../../report/ReportCard'
import { ASSIGNMENT_STATUS, hourMinute, num, toMs, vehicleLabel } from '../../../utils/format'
import { CARD, ENTER, STATUS_TONE, enterDelay, officeBtn } from '../office'
import { CardHead, OfficeIcon, PlateChip } from '../OfficeParts'
import { shortMs } from './detailText'

/* 요청 상세 오른쪽 열 (시안 화주요청상세 1번 "오른쪽"): 다음 할 일 · 배차 기사 · 맨 아래 글자 버튼 줄 */

/**
 * 다음 할 일 — 하차 완료일 때만: [완료 확인] (예전 운행 진행 판 맨 아래에서 옮김). 완료 상태의 평가는 RatingPanel tone="office"
 * 누르면 "확인 중…" → 판이 4px 위로 흐려지며 사라짐(부모가 leaving) → 상세를 다시 불러와 평가 판 · 알림
 */
export function NextCard({ busy, error, leaving, onConfirm }) {
  return (
    <section aria-labelledby="next-h" className={`rounded-xl border border-indigo-200 bg-[#FAFAFF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${leaving ? 'motion-safe:animate-[co-leave_var(--co-d2)_var(--co-eio)_both]' : ENTER}`} style={leaving ? undefined : enterDelay(1)}>
      <h2 id="next-h" className="px-5 pt-3.5 text-[16px] font-bold leading-6 text-gray-900">다음 할 일</h2>
      <div className="px-5 pb-4 pt-2">
        <p className="text-[15px] leading-[22px] text-gray-800">하차 내용(인수자 · 수량)을 확인하고 완료를 눌러 주세요. 완료하면 정산으로 넘어가요.</p>
        <Alert live className="mt-2">{error}</Alert>
        <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : onConfirm} className={`mt-3 w-full ${officeBtn('primary', 'lg')}`}>
          {busy
            ? <><span className="inline-flex motion-safe:animate-[co-turn_700ms_linear_infinite]"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg></span>확인 중…</>
            : <><OfficeIcon name="check" size={16} />완료 확인</>}
        </button>
      </div>
    </section>
  )
}

/**
 * 배차 기사: 사진 48 · 이름 · 선정/수락 시각 · 번호판 + 차종(조건에 맞으면 표시) · 수락 뒤 [전화 010-…](44px, 번호가 버튼에) + [문자]
 * 수락 전(PENDING): "기사님이 수락하면 연락처가 보여요" + 응답 기한. 평점은 상세 응답에 없어 보여 주지 않음
 */
export function DriverCard({ data, now, delay = 1 }) {
  const d = data.assignment
  const canceled = data.status === 'CANCELLED'
  if (!d || canceled) {
    return (
      <section aria-labelledby="drv-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
        <CardHead id="drv-h" title="배차 기사" />
        <p className="px-5 pb-4 pt-2 text-[15px] leading-[22px] text-gray-700">{canceled ? '배차되지 않고 취소됐어요.' : '아직 배차된 기사님이 없어요.'}</p>
      </section>
    )
  }
  const pending = d.status === 'PENDING'
  // 배차된 차가 요청 조건에 맞는지 (서버 수락 규칙과 같은 기준: 차종 같음 + 톤수 이상)
  const fits = d.vehicleType && (!data.requiredVehicleType || d.vehicleType === data.requiredVehicleType) && Number(d.tonnage) >= Number(data.requiredTonnage ?? 0)
  // 예전 AssignmentBadge 와 같은 상태 이름 (format ASSIGNMENT_STATUS). 색은 화주 상태 6색(office STATUS_TONE):
  // 수락 대기 = 주황, 배차 확정 · 출발 · 상차 완료 = 파랑(배차됨), 하차 완료 = 보라, 완료 = 초록, 거절 · 취소 = 회색
  const TONE = { PENDING: STATUS_TONE.REQUESTED, ACCEPTED: STATUS_TONE.ASSIGNED, DEPARTED: STATUS_TONE.ASSIGNED, PICKED_UP: STATUS_TONE.ASSIGNED, DELIVERED: STATUS_TONE.DELIVERED, COMPLETED: STATUS_TONE.COMPLETED }
  const tone = TONE[d.status] ?? STATUS_TONE.CANCELLED
  const chip = [ASSIGNMENT_STATUS[d.status]?.label ?? d.status, tone.chip, tone.dot]
  return (
    <section aria-labelledby="drv-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <CardHead id="drv-h" title="배차 기사" right={
        <span className={`inline-flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold ${chip[1]}`}><span className={`h-1.5 w-1.5 rounded-full ${chip[2]}`} aria-hidden="true" />{chip[0]}</span>
      } />
      <div className="px-5 pb-4 pt-3">
        <div className="flex items-center gap-3">
          <DriverAvatar url={d.driverProfileImageUrl} name={d.driverName} size="office" />
          <div className="min-w-0">
            <p className="text-[18px] font-bold leading-[26px] text-gray-900">{d.driverName} 기사님</p>
            <p className="text-[14px] leading-5 tabular-nums text-gray-600">{pending ? `${shortMs(toMs(d.assignedAt), now)} 선정` : `${shortMs(toMs(d.acceptedAt), now)} 수락`}</p>
          </div>
        </div>
        {d.plateNumber && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] font-semibold leading-5 text-gray-700">
            <PlateChip number={d.plateNumber} />
            <span>{vehicleLabel(d.vehicleType)} {num(d.tonnage, '톤')}{fits ? ' · 조건에 맞음' : ''}</span>
          </div>
        )}
        {pending ? (
          <p className="mt-2.5 text-[14px] font-semibold leading-5 text-amber-800">기사님이 수락하면 연락처가 보여요{d.acceptDeadline ? ` · ${hourMinute(d.acceptDeadline)}까지 응답` : ''}</p>
        ) : d.driverPhone && (
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <a href={`tel:${d.driverPhone}`} className={officeBtn('primary', 'lg')}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
              전화 <span className="tabular-nums">{d.driverPhone}</span>
            </a>
            <a href={`sms:${d.driverPhone}`} aria-label="문자 보내기" className={officeBtn('outline', 'lg')}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z" /></svg>
              문자
            </a>
          </div>
        )}
      </div>
    </section>
  )
}

/**
 * 맨 아래 글자 버튼 줄 (예전 "취소" 판 · 신고 판 → 한 줄): [요청 취소] / [배차 취소] · [문제 신고] + 상황 설명 한 줄
 * 요청 취소 실패 오류는 이 줄 안에 (칸은 늘 그려 둠 → 새 오류를 낭독기가 확실히 읽음)
 * 문제 신고: 기사님이 수락한 배차가 있을 때만 (서버가 수락 전 신고는 409)
 */
export function DetailFooter({ data, busy, error, onCancel, onCancelAssignment }) {
  const a = data.assignment
  const st = data.status
  if (st === 'CANCELLED') return null
  const report = a?.acceptedAt ? <ReportCard compact assignmentId={a.shipmentAssignmentId} targetName={a.driverName} /> : null
  const link = `inline-flex min-h-10 items-center rounded px-1 text-[15px] font-semibold underline-offset-4 transition-colors duration-(--co-d1) hover:underline motion-reduce:transition-none ${FOCUS}`
  let cancel = null
  let note = null
  if (st === 'REQUESTED') {
    cancel = <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : onCancel} className={`${link} text-red-700 hover:text-red-800`}>{busy ? '취소 중…' : '요청 취소'}</button>
    note = '배차 전이라 바로 취소할 수 있어요.'
  } else if (a?.status === 'PENDING' || a?.status === 'ACCEPTED') {
    cancel = <button type="button" onClick={() => onCancelAssignment(a)} className={`${link} text-red-700 hover:text-red-800`}>배차 취소</button>
    note = a.status === 'PENDING'
      ? '기사님이 수락하기 전이에요. 취소하고 다른 기사님을 찾을 수 있어요.'
      : '출발 전이라 배차를 취소할 수 있어요. 일정이 바뀐 거라면 먼저 위 [전화]로 기사님께 연락해 보세요.'
  } else if (st !== 'COMPLETED') {
    note = '기사님이 출발한 뒤에는 앱에서 취소할 수 없어요. 기사님께 먼저 연락해 주세요.'
  }
  if (!cancel && !report && !note) return null
  return (
    <div className="px-1">
      <Alert live className="mb-1">{error}</Alert>
      {cancel}
      {note && <p className="text-[14px] leading-5 text-gray-600">{note}</p>}
      {report && <div className={cancel || note ? 'mt-2' : ''}>{report}</div>}
    </div>
  )
}
