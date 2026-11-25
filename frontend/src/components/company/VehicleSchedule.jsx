import { useEffect, useState } from 'react'
import { getCompanyVehicleSchedule } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { dateKey, shift, timeLabel, scheduleEntry, returnScheduleEntry, occursOn, daySegments, scheduleRangeLabel } from './vehicleScheduleData'
import './VehicleSchedule.css'
import VehicleScheduleDetail from './VehicleScheduleDetail'

const HOUR_HEIGHT = 24
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const fullDate = date => `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`
const rangeLabel = scheduleRangeLabel
const FILTERS = ['전체 일정', '운송 예약됨', '수락 대기', '배차됨', '배차 확정', '출발', '운송 중', '하차 완료', '완료', '차량 반납 예정', '차량 반납 대기', '차량 복귀 중', '반납 확인 대기', '차량 반납 완료', '취소', '거절']
function EventContent({ event, continued = false }) {
  return <><strong>{continued ? '이전 날부터 · ' : ''}{rangeLabel(event)}</strong><span>{event.from} →<br />{event.to}</span><span className={`vs-badge vs-${event.tone}`}>{event.status}</span>{!event.returnEvent && !event.deliveredAt && event.deliveryTimeSource && <small className="vs-event-source">{event.deliveryTimeSource === 'AUTO' ? '하차 자동 계산' : '하차 직접 지정'}</small>}</>
}

export default function VehicleSchedule({ vehicleInfo, vehicleId }) {
  const [now, setNow] = useState(() => new Date())
  const [view, setView] = useState('week')
  const [anchor, setAnchor] = useState(() => new Date())
  const [filter, setFilter] = useState('전체 일정')
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState({ key: '', events: [], error: '' })
  const [retry, setRetry] = useState(0)
  const days = Array.from({ length: 7 }, (_, i) => shift(anchor, -((anchor.getDay() + 6) % 7) + i))
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const monthDays = Array.from({ length: 42 }, (_, i) => shift(monthStart, i - ((monthStart.getDay() + 6) % 7)))
  const from = dateKey(view === 'month' ? monthDays[0] : days[0])
  const to = dateKey(shift(view === 'month' ? monthDays[41] : days[6], 1))
  const queryKey = `${vehicleId}:${from}:${to}:${retry}`
  const loading = result.key !== queryKey
  const filtered = (loading ? [] : result.events).filter(event => filter === '전체 일정' || event.status === filter)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    getCompanyVehicleSchedule(vehicleId, { from, to }, controller.signal).then(response => {
      if (!controller.signal.aborted) setResult({ key: queryKey, events: response.data.flatMap(row => {
        const returning = returnScheduleEntry(row)
        return [scheduleEntry(row), ...(returning ? [returning] : [])]
      }), error: '' })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ key: queryKey, events: [], error: errorMessage(error) })
    })
    return () => controller.abort()
  }, [vehicleId, from, to, queryKey])
  function navigate(direction) {
    setAnchor(view === 'month' ? new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1) : shift(anchor, direction * 7))
    setSelected(null)
  }
  return <div className="vs-layout"><div className="vs-layout-grid"><div className="vs-main-column">{vehicleInfo}<section className="vehicle-schedule" aria-labelledby="vehicle-schedule-title" aria-busy={loading}>
    <header className="vs-heading vs-toolbar">
      <h2 id="vehicle-schedule-title"><span aria-hidden="true">▦</span> 차량 일정</h2>
      <div className="vs-tabs" role="group" aria-label="일정 보기 방식">{[['week', '주간 시간표'], ['list', '목록'], ['month', '월간']].map(([value, label]) => <button key={value} type="button" aria-pressed={view === value} className={view === value ? 'active' : ''} onClick={() => { setView(value); setSelected(null) }}>{label}</button>)}</div>
      <select aria-label="일정 상태 필터" value={filter} onChange={event => { setFilter(event.target.value); setSelected(null) }}>{FILTERS.map(status => <option key={status}>{status}</option>)}</select>
    </header>
    <div className="vs-navigation"><button type="button" onClick={() => navigate(-1)}>‹ 이전 {view === 'month' ? '달' : '주'}</button><h3>{view === 'month' ? `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월` : `${fullDate(days[0])} ~ ${days[6].getMonth() + 1}월 ${days[6].getDate()}일 (${WEEKDAYS[days[6].getDay()]})`}</h3><div><button type="button" className="vs-today" onClick={() => { setAnchor(new Date()); setSelected(null) }}>오늘</button><button type="button" onClick={() => navigate(1)}>다음 {view === 'month' ? '달' : '주'} ›</button></div></div>
    {loading ? <p className="vs-no-results" role="status">차량 일정을 불러오는 중이에요.</p> : result.error ? <div className="vs-fetch-error" role="alert"><p>{result.error}</p><button type="button" onClick={() => { setSelected(null); setRetry(value => value + 1) }}>다시 불러오기</button></div> : <>
      {view === 'week' && <div className="vs-scroll vs-week-scroll" tabIndex={0} role="region" aria-label="주간 시간표, 00시부터 24시까지 스크롤"><div className="vs-week" style={{ '--vs-hour-height': `${HOUR_HEIGHT}px` }}>
        <div className="vs-week-head"><span>시간</span>{days.map(date => <span key={dateKey(date)} className={`${dateKey(date) === dateKey(now) ? 'is-today' : ''} ${date.getDay() === 0 ? 'is-sunday' : ''}`}>{date.getMonth() + 1}.{date.getDate()} ({WEEKDAYS[date.getDay()]})</span>)}</div>
        <div className="vs-week-body" style={{ height: 24 * HOUR_HEIGHT + 32 }}><div className="vs-hours">{Array.from({ length: 25 }, (_, i) => <span key={i} style={{ top: i * HOUR_HEIGHT }}>{String(i).padStart(2, '0')}:00</span>)}</div>
          {days.map(date => { const segments = daySegments(filtered, date); const today = dateKey(date) === dateKey(now); return <div key={dateKey(date)} className={`vs-day ${today ? 'is-today' : ''}`}>
            {today && <div className="vs-now" style={{ top: (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT }}><span>현재 {timeLabel(now)}</span></div>}
            {!segments.length && <div className="vs-empty"><span aria-hidden="true">▦</span>{filter === '전체 일정' ? '등록 일정 없음' : '해당 상태 일정 없음'}</div>}
            {segments.map(({ event, startHour, endHour, continued, lane, lanes }) => <button key={event.id} type="button" aria-pressed={selected?.id === event.id} onClick={() => setSelected(event)} aria-label={`${event.from}, ${rangeLabel(event)}, ${event.status}`} title={`${event.startAt} ~ ${event.endAt || '종료 미정'} · ${event.from} → ${event.to} · ${event.status}`} className={`vs-event vs-event-${event.tone} ${endHour - startHour <= 3 ? 'vs-event-compact' : ''} ${endHour - startHour < 2 ? 'vs-event-point' : ''} ${event.unknownEnd ? 'vs-event-unknown' : ''} ${selected?.id === event.id ? 'selected' : ''}`} style={{ top: startHour * HOUR_HEIGHT, height: Math.max(24, (endHour - startHour) * HOUR_HEIGHT), left: `calc(${lane / lanes * 100}% + 3px)`, width: `calc(${100 / lanes}% - 6px)` }}><EventContent event={event} continued={continued} /></button>)}
          </div> })}
        </div>
      </div></div>}
      {view === 'list' && <div className="vs-list">{filtered.length ? filtered.map(event => <button type="button" key={event.id} aria-pressed={selected?.id === event.id} onClick={() => setSelected(event)}><span className="vs-list-date">{event.date}</span><EventContent event={event} /></button>) : <p className="vs-no-results">이 기간에 표시할 일정이 없습니다.</p>}</div>}
      {view === 'month' && <div className="vs-scroll"><div className="vs-month">{['월', '화', '수', '목', '금', '토', '일'].map(day => <div className="vs-month-label" key={day}>{day}</div>)}{monthDays.map(date => <div key={dateKey(date)} className={`vs-month-day ${date.getMonth() !== anchor.getMonth() ? 'outside' : ''} ${dateKey(date) === dateKey(now) ? 'is-today' : ''}`}><span>{date.getDate()}</span>{filtered.filter(event => occursOn(event, date)).map(event => <button key={event.id} type="button" className={`vs-badge vs-${event.tone}`} aria-pressed={selected?.id === event.id} onClick={() => setSelected(event)}>{event.date !== dateKey(date) ? '계속 · ' : ''}{rangeLabel(event)} · {event.status}</button>)}</div>)}</div></div>}
    </>}
    <p className="vs-footnote">등록 일정이 없는 시간도 배차 가능을 의미하지 않습니다. 점선 일정은 종료 미정입니다. 기존 요청의 위치 정보가 없거나 경로 조회에 실패하면 예상 시각을 계산할 수 없습니다.</p>
  </section></div><VehicleScheduleDetail event={loading ? null : result.events.find(event => event.id === selected?.id) || selected} onClose={() => setSelected(null)} onLoanChanged={() => setRetry(value => value + 1)} /></div></div>
}
