import api from './axios'

// 담당: 운송 요청 (회사)
export const estimateFee = (body) => api.post('/api/requests/estimate', body)
export const createRequest = (body) => api.post('/api/requests', body)
export const getMyRequests = (params) => api.get('/api/requests', { params })
export const getSummary = () => api.get('/api/requests/summary')
export const getRequest = (id) => api.get(`/api/requests/${id}`)
export const cancelRequest = (id) => api.post(`/api/requests/${id}/cancel`)
