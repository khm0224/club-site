import api from './axios'

// P5-1 정기 배송 규칙 (화주). repeatDays = ['TUE','FRI'] · pickupTime = '09:00' · startDate/endDate = 'YYYY-MM-DD'
export const getRecurring = () => api.get('/api/recurring')
// { templateShipmentId, repeatDays, pickupTime, startDate, endDate, vehicleCount?, preferredDriverId?, excludedCargoConfirmed }
export const createRecurring = (body) => api.post('/api/recurring', body)
// 앞으로 만들 회차의 조건을 통째로 { repeatDays, pickupTime, startDate, endDate, vehicleCount?, preferredDriverId? }
export const updateRecurring = (id, body) => api.patch(`/api/recurring/${id}`, body)
export const pauseRecurring = (id) => api.post(`/api/recurring/${id}/pause`)
export const resumeRecurring = (id) => api.post(`/api/recurring/${id}/resume`)
export const endRecurring = (id) => api.post(`/api/recurring/${id}/end`)

// P5-3 날짜 예외. exceptionType = SKIP(쉬기) · EXTRA(추가 운행) · OVERRIDE(그날 시각 · 대수 변경)
// body { serviceDate, exceptionType, pickupTime?, vehicleCount?, reason? } · 응답 applied = 이미 요청에 반영됨(지울 수 없음)
export const getRecurringExceptions = (id) => api.get(`/api/recurring/${id}/exceptions`)
export const addRecurringException = (id, body) => api.post(`/api/recurring/${id}/exceptions`, body)
export const deleteRecurringException = (id, exceptionId) => api.delete(`/api/recurring/${id}/exceptions/${exceptionId}`)
