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
