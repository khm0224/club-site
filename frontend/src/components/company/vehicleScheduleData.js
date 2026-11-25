export const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
export const timeLabel = value => value ? `${String(new Date(value).getHours()).padStart(2, '0')}:${String(new Date(value).getMinutes()).padStart(2, '0')}` : '종료 미정'
export const scheduleRangeLabel = event => {
  const endDay = event.endAt && dateKey(new Date(event.endAt)) !== dateKey(new Date(event.startAt))
    ? `${new Date(event.endAt).getMonth() + 1}.${new Date(event.endAt).getDate()} ` : ''
  return `${timeLabel(event.startAt)} ~ ${endDay}${timeLabel(event.endAt)}`
}
const STATES = {
  REQUESTED: ['운송 예약됨', 'purple'], PENDING: ['수락 대기', 'orange'], ACCEPTED: ['배차 확정', 'blue'], ASSIGNED: ['배차됨', 'blue'],
  DEPARTED: ['출발', 'blue'], PICKED_UP: ['운송 중', 'blue'], DELIVERED: ['하차 완료', 'green'], COMPLETED: ['완료', 'green'],
  CANCELLED: ['취소', 'gray'], REJECTED: ['거절', 'gray'],
}
export function scheduleEntry(row) {
  const code = row.shipmentStatus === 'CANCELLED' ? 'CANCELLED' : row.assignmentStatus || row.shipmentStatus
  const [status, tone] = STATES[code] || [code, 'gray']
  const startAt = row.pickedUpAt || row.pickupAt
  // A delivery deadline and reservation buffers are not estimated arrival times.
  const endAt = row.deliveredAt || (row.deliveryAt && row.deliveryAt > startAt ? row.deliveryAt : null)
  return { ...row, id: row.shipmentId, status, tone, startAt, endAt, date: startAt?.slice(0, 10),
    from: row.pickupAddress, to: row.deliveryAddress, code, requestNo: `#${row.shipmentId}`, driver: row.driver || '미선정',
    unknownEnd: !endAt, closed: ['CANCELLED', 'REJECTED', 'COMPLETED', 'DELIVERED'].includes(code) }
}
export function occursOn(event, day) {
  const start = new Date(event.startAt)
  if (event.unknownEnd) return start < shift(day, 1) && (start >= day || !event.closed)
  return start < shift(day, 1) && (new Date(event.endAt) > day || start >= day)
}

export function returnScheduleEntry(row, now = Date.now()) {
  if (!row.vehicleLoanStatus || row.vehicleLoanStatus === 'CANCELLED' || row.shipmentStatus === 'CANCELLED') return null
  const startAt = row.vehicleReturnStartedAt || row.vehicleReturnWorkEndsAt || row.deliveredAt || row.deliveryAt
  if (!startAt) return null
  const states = { RESERVED: '차량 반납 예정', IN_USE: '차량 반납 대기', RETURNING: '차량 복귀 중', RETURN_PENDING: '반납 확인 대기', RETURNED: '차량 반납 완료' }
  const confirmed = row.vehicleLoanStatus === 'RETURNED'
  const overdue = !confirmed && ['IN_USE', 'RETURNING', 'RETURN_PENDING'].includes(row.vehicleLoanStatus) && Date.parse(row.vehicleReturnDueAt) < now
  const endAt = overdue ? null : row.vehicleReturnedAt || row.vehicleReturnDueAt
  return { ...scheduleEntry(row), id: `return-${row.shipmentId}`, returnEvent: true,
    status: states[row.vehicleLoanStatus], tone: confirmed ? 'green' : 'orange', startAt, endAt,
    date: startAt.slice(0, 10),
    from: row.vehicleReturnFromAddress || row.deliveryAddress,
    to: row.vehicleReturnAddress, unknownEnd: !endAt, closed: confirmed }
}
export function daySegments(events, day) {
  const next = shift(day, 1)
  const segments = events.filter(event => occursOn(event, day)).map(event => {
    const actualStart = new Date(event.startAt)
    const start = new Date(Math.max(day.getTime(), actualStart.getTime()))
    const end = event.endAt ? new Date(Math.min(next.getTime(), new Date(event.endAt).getTime())) : start
    const startHour = start.getHours() + start.getMinutes() / 60
    const endHour = end.getTime() === next.getTime() ? 24 : end.getHours() + end.getMinutes() / 60
    return { event, startHour, endHour: Math.max(startHour, endHour), continued: actualStart < day }
  }).sort((a, b) => a.startHour - b.startHour || b.endHour - a.endHour)
  const laneEnds = []
  for (const segment of segments) {
    let lane = laneEnds.findIndex(end => end <= segment.startHour)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = Math.max(segment.startHour + 1, segment.endHour)
    segment.lane = lane
  }
  return segments.map(segment => ({ ...segment, lanes: laneEnds.length }))
}
