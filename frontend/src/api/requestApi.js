import api from './axios'

// 담당: 운송 요청 (회사)
export const estimateFee = (body) => api.post('/api/requests/estimate', body)
export const createRequest = (body) => api.post('/api/requests', body)
export const getMyRequests = (params) => api.get('/api/requests', { params })
export const getSummary = () => api.get('/api/requests/summary')
export const getRequest = (id) => api.get(`/api/requests/${id}`)
export const updateDeliveryTime = (id, deliveryAt) => api.patch(`/api/requests/${id}/delivery-time`, { deliveryAt })
export const cancelRequest = (id) => api.post(`/api/requests/${id}/cancel`)
// P4-5 운행 진행 (지점별 도착 · 완료 · 인수자) / 하차 완료 뒤 완료 확인 (DELIVERED → COMPLETED)
export const getRequestVisits = (id) => api.get(`/api/requests/${id}/visits`)
export const confirmRequest = (id) => api.post(`/api/requests/${id}/confirm`)
// P6-3 평가 (화주 → 기사): 상태 / 남기기 { score 1~5, comment? }
export const getRequestRating = (id) => api.get(`/api/requests/${id}/rating`)
export const rateDriver = (id, body) => api.post(`/api/requests/${id}/rating`, body)

export const getRoadDistance = (body) => api.post('/api/requests/road-distance', body)
export const getRegistrationQuote = (body) => api.post('/api/requests/quotes', body)
export const getSchedulePreview = (body, signal) => api.post('/api/requests/schedule-preview', body, { signal })
