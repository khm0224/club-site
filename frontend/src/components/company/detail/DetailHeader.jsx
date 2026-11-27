import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../../common/ui'
import { driveTime, num, toMs, won } from '../../../utils/format'
import { ENTER, enterDelay, officeBtn, useChangeCount } from '../office'
import { OfficeIcon, StatusChip, UrgentChips } from '../OfficeParts'
import { nameOf, routeText } from '../shipmentRow'
import Collapse, { Chevron } from './Collapse'
import { shortMs } from './detailText'

/*
 * 요청 상세 머리 (시안 화주요청상세 1번 "머리") — 목록 줄과 같은 순서라 누른 그 건이 맞는지 바로 보임
 * 1줄: 이 건 이름(없으면 경로) + 상태 + 긴급 / 2줄: 경로 · km · 운행 시간 / 3줄: 요청 번호 · 등록 · 묶음 n대 중 k번째 [다른 차 보기]
 * 오른쪽: [정기 배송으로 설정](취소 아님) [같은 조건으로 다시 요청]
 * 상태가 자동 확인으로 바뀌면 상태 표시가 0.92 → 1
 */
const REPEAT = 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3'
const COPY = 'M8 8h11v11H8zM5 16V5h11'
const Line = ({ d }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

export default function DetailHeader({ data, now, onCopy }) {
  const canceled = data.status === 'CANCELLED'
  const popN = useChangeCount(data.status)
  const titled = !!data.title?.trim()
  const drive = driveTime(data.distanceKm)
  const routeLine = [titled && routeText(data), data.tripType === 'ROUND_TRIP' && '왕복', data.distanceKm != null && num(data.distanceKm, 'km'), drive].filter(Boolean).join(' · ')
  // 묶음 (같은 groupId 요청들, 상세 응답 groupRequests). 번호 순서로 k번째
  const members = (data.groupRequests?.length ?? 0) > 1 ? [...data.groupRequests].sort((a, b) => a.shipmentId - b.shipmentId) : []
  const k = members.findIndex((m) => m.shipmentId === data.shipmentId) + 1
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <header className={ENTER} style={enterDelay(0)}>
      <Link to="/company/requests" className={`-ml-1 inline-flex min-h-10 items-center gap-1 rounded px-1 text-[15px] font-semibold text-gray-600 hover:text-gray-900 ${FOCUS}`}>
        <OfficeIcon name="right" size={16} className="rotate-180" />요청 목록
      </Link>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[24px] font-bold leading-8 text-gray-900">
            {nameOf(data)}
            <span key={popN} className="inline-flex"><StatusChip status={data.status} pending={data.status === 'ASSIGNED' && data.assignment?.status === 'PENDING'} awaitPay={data.status === 'REQUESTED' && data.payment?.method === 'PREPAID' && data.payment?.status === 'WAITING'} pop={popN > 0} /></span>
            <UrgentChips rows={[data]} now={now} />
          </h1>
          {routeLine && <p className="mt-0.5 text-[16px] font-medium leading-6 text-gray-700">{routeLine}</p>}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[14px] leading-5 tabular-nums text-gray-600">
            요청 {data.shipmentId} · {shortMs(toMs(data.requestedAt), now)} 등록
            {/* 단독 요청: 예전 모집 · 배차 현황 판의 "차량 1대분"을 이 줄로 */}
            {members.length === 0 && ' · 차량 1대분'}
            {members.length > 0 && (
              <>
                {' · '}묶음 {members.length}대 중 {k}번째
                <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}
                  className={`ml-1 inline-flex min-h-10 items-center gap-1 rounded px-1 font-semibold text-indigo-700 hover:text-indigo-800 ${FOCUS}`}>
                  다른 차 보기<Chevron open={open} />
                </button>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* P5-1: 이 요청을 틀로 정기 배송 규칙 만들기 (취소된 요청은 틀로 쓰지 않음) */}
          {!canceled && (
            <Link to={`/company/requests/${data.shipmentId}/recurring`} className={officeBtn('outline')}><Line d={REPEAT} />정기 배송으로 설정</Link>
          )}
          <button type="button" onClick={onCopy} className={officeBtn('outline')}><Line d={COPY} />같은 조건으로 다시 요청</button>
        </div>
      </div>
      {members.length > 0 && (
        <Collapse id={panelId} open={open}>
          <nav aria-label="같은 묶음의 차량별 요청" className="px-1 pb-1 pt-2">
            <p className="text-[14px] leading-5 text-gray-600">차량별로 배차 · 취소돼요. 전체 {members.length}대 · 확정 {num(data.confirmedVehicleCount ?? 0)}대</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {members.map((m, i) => {
                const me = m.shipmentId === data.shipmentId
                return (
                  <li key={m.shipmentId}>
                    <Link to={`/company/requests/${m.shipmentId}`} aria-current={me ? 'page' : undefined}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-1.5 text-[14px] font-semibold ${me ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'} ${FOCUS}`}>
                      {i + 1}번째 · 요청 {m.shipmentId}
                      <StatusChip status={m.status} />
                      <span className="font-medium tabular-nums text-gray-600">{num(m.cargoWeightKg, 'kg')} · {won(m.estimatedFare)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </Collapse>
      )}
    </header>
  )
}
