import api from './axios'

// 담당: 배차 · 운송 진행 (기사)
export const getOpenRequests = (params) => api.get('/api/requests/open', { params })
export const getOpenRequest = (id) => api.get(`/api/requests/open/${id}`)
export const acceptRequest = (id) => api.post(`/api/requests/${id}/accept`)

export const getMyAssignments = (params) => api.get('/api/assignments', { params })
export const getCurrentAssignments = () => api.get('/api/assignments/current')
export const getAssignment = (id) => api.get(`/api/assignments/${id}`)
// step: depart(출발) / pickup(상차) / complete(하차) / cancel(취소)
export const changeAssignment = (id, step) => api.post(`/api/assignments/${id}/${step}`)
