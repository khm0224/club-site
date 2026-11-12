import api from './axios'

// 담당: 운송 요청 (회사)
export const estimateFee = (body) => api.post('/api/requests/estimate', body)
export const createRequest = (body) => api.post('/api/requests', body)
export const getMyRequests = (params) => api.get('/api/requests', { params })
export const getSummary = () => api.get('/api/requests/summary')
export const getRequest = (id) => api.get(`/api/requests/${id}`)
export const cancelRequest = (id) => api.post(`/api/requests/${id}/cancel`)
// P4-5 운행 진행 (지점별 도착 · 완료 · 인수자) / 하차 완료 뒤 완료 확인 (DELIVERED → COMPLETED)
export const getRequestVisits = (id) => api.get(`/api/requests/${id}/visits`)
export const confirmRequest = (id) => api.post(`/api/requests/${id}/confirm`)
