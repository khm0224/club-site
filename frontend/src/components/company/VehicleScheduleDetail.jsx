import { Link } from 'react-router-dom'
import VehicleLoanPanel from '../common/VehicleLoanPanel'
import { cargoTypeLabel } from '../../utils/format'

const ICONS = {
  truck: 'M1 4h13v12H1z M14 8h4l4 4v4h-8 M7 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0 M20 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  file: 'M6 2h8l4 4v16H6z M14 2v5h4 M9 12h6 M9 16h6',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  calendar: 'M4 5h16v16H4z M8 2v6 M16 2v6 M4 11h16',
  user: 'M16 6a4 4 0 1 0-8 0 4 4 0 0 0 8 0 M4 22v-3a8 8 0 0 1 16 0v3z',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 4l10 5',
  clock: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0 M12 6v6l4 2',
  check: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0 M7 12l3 3 7-7',
}

function Icon({ name }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
}

function Fields({ rows }) {
  return <dl className="vs-panel-fields">{rows.map(([icon, label, value]) => <div key={label}><dt><Icon name={icon} /><span>{label}</span></dt><dd>{value}</dd></div>)}</dl>
}

const dateLabel = value => {
  if (!value) return '미정'
  const date = new Date(value)
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${'일월화수목금토'[date.getDay()]}) ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export default function VehicleScheduleDetail({ event, onClose, onLoanChanged }) {
  return <aside className="vs-panel" aria-labelledby="vs-panel-title">
    <header className="vs-panel-heading"><h2 id="vs-panel-title"><Icon name="truck" />{event?.returnEvent ? '차량 반납 상세' : '운송 상세'}</h2>{event && <button type="button" onClick={onClose} aria-label="선택한 일정 닫기">×</button>}</header>
    <div aria-live="polite" aria-atomic="true">
      {!event ? <div className="vs-panel-empty"><span><Icon name="calendar" /></span><strong>일정을 선택해 주세요</strong><p>시간표나 목록에서 일정을 선택하면<br />상세 정보를 확인할 수 있어요.</p></div> : <>
        <span className={`vs-badge vs-${event.tone}`}>{event.status}</span>
        <Fields rows={[
          ['file', '요청 번호', event.requestNo],
          ['pin', '운송 구간', `${event.from} → ${event.to}`],
          ['calendar', event.returnEvent ? '복귀 시작' : '상차 예정', dateLabel(event.returnEvent ? event.startAt : event.pickupAt)],
          ['calendar', event.returnEvent ? '반납 기한' : '하차 예정', <span>{dateLabel(event.returnEvent ? event.vehicleReturnDueAt : event.deliveryAt)}{!event.returnEvent && event.deliveryTimeSource && <small className="vs-estimate-source">{event.deliveryTimeSource === 'AUTO' ? '자동 계산' : '직접 지정'}</small>}</span>],
          ...(event.deliveryDueAt ? [['clock', '하차 기한', dateLabel(event.deliveryDueAt)]] : []),
          ...(event.pickedUpAt ? [['check', '실제 상차', dateLabel(event.pickedUpAt)]] : []),
          ...(event.deliveredAt ? [['check', '실제 하차', dateLabel(event.deliveredAt)]] : []),
          ['user', '담당 기사', event.driver],
          ['box', '화물', event.cargoDescription || cargoTypeLabel(event.cargoType)],
          ['box', '화물 중량', event.cargoWeightKg == null ? '미정' : `${Number(event.cargoWeightKg).toLocaleString()} kg`],
        ]} />
          <div className="vs-panel-history"><Fields rows={[
            ['clock', '요청 접수 시각', dateLabel(event.requestedAt)],
            ['clock', '배차 등록 시각', event.assignedAt ? dateLabel(event.assignedAt) : '미배차'],
            ['check', '기사 수락 시각', event.acceptedAt ? dateLabel(event.acceptedAt) : '미확정'],
          ]} /></div>
          {event.vehicleLoanStatus && <VehicleLoanPanel key={event.shipmentId} shipmentId={event.shipmentId} mode="company" bare onChanged={onLoanChanged} />}
          {event.canViewRequest && <Link className="vs-panel-link" to={`/company/requests/${event.shipmentId}`}>운송 요청 상세 보기</Link>}
      </>}
    </div>
  </aside>
}
