import { useState } from 'react'
import './VehicleSchedule.css'
import VehicleScheduleDetail from './VehicleScheduleDetail'

// Frontend preview only. These fixtures do not represent this vehicle's real bookings.
const HOUR_HEIGHT = 24 // About 18 hours fit in the 500px scroll viewport.
const DEMO_TODAY = new Date(2026, 10, 25)
const EVENTS = [
  { id: 1, date: '2026-11-23', start: 9, end: 14, from: '서울 물류센터', to: '인천 물류센터', status: '완료', tone: 'green', requestNo: '#SH-20261123-001', driver: '이준호', cargo: '생활용품', weight: '5톤', receivedAt: '2026-11-22T11:00', confirmedAt: '2026-11-22T15:30' },
  { id: 2, date: '2026-11-25', start: 10, end: 15, from: '인천 물류센터', to: '대전 물류센터', status: '배차 확정', tone: 'blue', requestNo: '#SH-20261125-001', driver: '김민수', cargo: '일반화물', weight: '8톤', receivedAt: '2026-11-24T14:00', confirmedAt: '2026-11-24T16:30' },
  { id: 3, date: '2026-11-26', start: 9, end: 12, from: '대전 물류센터', to: '청주 물류센터', status: '운송 예약됨', tone: 'purple', requestNo: '#SH-20261126-001', driver: '미선정', cargo: '식품', weight: '3톤', receivedAt: '2026-11-24T17:00', confirmedAt: null },
  { id: 4, date: '2026-11-27', start: 13, end: 16, from: '정비 예정', to: '정기 점검', status: '정비', tone: 'orange', servicePlace: '회사 지정 정비소', note: '차량 정기 점검 및 소모품 확인' },
]
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
const time = hour => `${String(hour).padStart(2, '0')}:00`
const fullDate = date => `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`

function EventContent({ event }) {
  return <><strong>{time(event.start)} ~ {time(event.end)}</strong><span>{event.from}{event.status === '정비' ? <><br />({event.to})</> : <> →<br />{event.to}</>}</span><span className={`vs-badge vs-${event.tone}`}>{event.status}</span></>
}

export default function VehicleSchedule({ vehicleInfo }) {
  const [view, setView] = useState('week')
  const [anchor, setAnchor] = useState(DEMO_TODAY)
  const [filter, setFilter] = useState('전체 일정')
  const [selected, setSelected] = useState(null)
  const monday = shift(anchor, -((anchor.getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => shift(monday, i))
  const filtered = EVENTS.filter(event => filter === '전체 일정' || event.status === filter)
  const weekEvents = filtered.filter(event => event.date >= dateKey(days[0]) && event.date <= dateKey(days[6]))
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const monthDays = Array.from({ length: 42 }, (_, i) => shift(monthStart, i - ((monthStart.getDay() + 6) % 7)))
  function navigate(direction) {
    setAnchor(view === 'month' ? new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1) : shift(anchor, direction * 7))
    setSelected(null)
  }
  return <div className="vs-layout"><div className="vs-layout-grid"><div className="vs-main-column">{vehicleInfo}<section className="vehicle-schedule" aria-labelledby="vehicle-schedule-title">
    <header className="vs-heading vs-toolbar">
      <h2 id="vehicle-schedule-title"><span aria-hidden="true">▦</span> 차량 일정</h2>
      <div className="vs-tabs" role="group" aria-label="일정 보기 방식">{[['week', '주간 시간표'], ['list', '목록'], ['month', '월간']].map(([value, label]) => <button key={value} type="button" aria-pressed={view === value} className={view === value ? 'active' : ''} onClick={() => { setView(value); setSelected(null) }}>{label}</button>)}</div>
      <select aria-label="일정 상태 필터" value={filter} onChange={event => { setFilter(event.target.value); setSelected(null) }}>{['전체 일정', '운송 예약됨', '배차 확정', '완료', '정비'].map(status => <option key={status}>{status}</option>)}</select>
    </header>
    <div className="vs-navigation"><button type="button" onClick={() => navigate(-1)}>‹ 이전 {view === 'month' ? '달' : '주'}</button><h3>{view === 'month' ? `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월` : `${fullDate(days[0])} ~ ${days[6].getMonth() + 1}월 ${days[6].getDate()}일 (${WEEKDAYS[days[6].getDay()]})`}</h3><div><button type="button" className="vs-today" onClick={() => { setAnchor(DEMO_TODAY); setSelected(null) }}>오늘</button><button type="button" onClick={() => navigate(1)}>다음 {view === 'month' ? '달' : '주'} ›</button></div></div>
    {view === 'week' && <div className="vs-scroll vs-week-scroll" tabIndex={0} role="region" aria-label="주간 시간표, 00시부터 24시까지 스크롤"><div className="vs-week" style={{ '--vs-hour-height': `${HOUR_HEIGHT}px` }}>
      <div className="vs-week-head"><span>시간</span>{days.map(date => <span key={dateKey(date)} className={`${dateKey(date) === dateKey(DEMO_TODAY) ? 'is-today' : ''} ${date.getDay() === 0 ? 'is-sunday' : ''}`}>{date.getMonth() + 1}.{date.getDate()} ({WEEKDAYS[date.getDay()]})</span>)}</div>
      <div className="vs-week-body" style={{ height: 24 * HOUR_HEIGHT + 32 }}><div className="vs-hours">{Array.from({ length: 25 }, (_, i) => <span key={i} style={{ top: `${i * HOUR_HEIGHT}px` }}>{time(i)}</span>)}</div>
        {days.map(date => { const events = weekEvents.filter(event => event.date === dateKey(date)); const today = dateKey(date) === dateKey(DEMO_TODAY); return <div key={dateKey(date)} className={`vs-day ${today ? 'is-today' : ''}`}>
          {today && <div className="vs-now" style={{ top: 8 * HOUR_HEIGHT }}><span>예시 현재 08:00</span></div>}
          {events.length === 0 && <div className="vs-empty"><span aria-hidden="true">▦</span>등록 일정 없음</div>}
          {events.map(event => <button key={event.id} type="button" onClick={() => setSelected(event)} aria-label={`${event.from}, ${time(event.start)}부터 ${time(event.end)}까지, ${event.status}`} title={`${time(event.start)} ~ ${time(event.end)} · ${event.from} → ${event.to} · ${event.status}`} className={`vs-event vs-event-${event.tone} ${event.end - event.start <= 3 ? 'vs-event-compact' : ''} ${selected?.id === event.id ? 'selected' : ''}`} style={{ top: event.start * HOUR_HEIGHT, height: (event.end - event.start) * HOUR_HEIGHT }}><EventContent event={event} /></button>)}
        </div> })}
      </div>
    </div></div>}
    {view === 'list' && <div className="vs-list">{weekEvents.length ? weekEvents.map(event => <button type="button" key={event.id} onClick={() => setSelected(event)}><span className="vs-list-date">{event.date.slice(5).replace('-', '.')}</span><EventContent event={event} /></button>) : <p className="vs-no-results">이 기간에 표시할 일정이 없습니다.</p>}</div>}
    {view === 'month' && <div className="vs-scroll"><div className="vs-month">{['월', '화', '수', '목', '금', '토', '일'].map(day => <div className="vs-month-label" key={day}>{day}</div>)}{monthDays.map(date => <div key={dateKey(date)} className={`vs-month-day ${date.getMonth() !== anchor.getMonth() ? 'outside' : ''} ${dateKey(date) === dateKey(DEMO_TODAY) ? 'is-today' : ''}`}><span>{date.getDate()}</span>{filtered.filter(event => event.date === dateKey(date)).map(event => <button key={event.id} type="button" className={`vs-badge vs-${event.tone}`} onClick={() => setSelected(event)}>{time(event.start)} {event.status}</button>)}</div>)}</div></div>}
    <p className="vs-footnote">디자인 확인을 위한 예시 데이터입니다. 실제 차량 일정과 연결되지 않습니다. 등록 일정이 없는 시간도 배차 가능을 의미하지 않습니다.</p>
  </section></div><VehicleScheduleDetail event={selected} onClose={() => setSelected(null)} /></div></div>
}
