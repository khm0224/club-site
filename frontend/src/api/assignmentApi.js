import api from './axios'

// 담당: 배차 · 운송 진행 (기사)
export const getOpenRequests = (params) => api.get('/api/requests/open', { params })
export const getOpenRequest = (id) => api.get(`/api/requests/open/${id}`)

// P3-3 지원: body { vehicleId?, message? } (비우면 선정 때 차량 지정) → 201 지원서
export const applyRequest = (id, body = {}) => api.post(`/api/requests/${id}/applications`, body)
// 검토 중(PENDING) 지원서만 철회됨 (그 밖은 409)
export const withdrawApplication = (id) => api.post(`/api/applications/${id}/withdraw`)
// 내 지원 목록: { status?(PENDING · SELECTED · REJECTED · WITHDRAWN · CANCELLED), page(1부터), size(최대 50) } → PageResponse<MyApplicationItem>
export const getMyApplications = (params) => api.get('/api/applications/me', { params })

export const getMyAssignments = (params) => api.get('/api/assignments', { params })
export const getCurrentAssignments = () => api.get('/api/assignments/current')
export const getAssignment = (id) => api.get(`/api/assignments/${id}`)
// step: depart(출발) / pickup(상차) / complete(하차) / cancel(취소)
export const changeAssignment = (id, step) => api.post(`/api/assignments/${id}/${step}`)

// P4-4 운행 지점: 순서대로 (최초 상차지 → 경유지 → 최종 하차지). current = 지금 처리할 지점
export const getVisits = (id) => api.get(`/api/assignments/${id}/visits`)
export const arriveVisit = (id, executionId) => api.post(`/api/assignments/${id}/visits/${executionId}/arrive`)
// body { receiverName?(하차 지점 필수), memo?, operations?: [{ cargoItemId, operationType, weightKg, quantity }] } (비우면 계획 그대로)
export const completeVisit = (id, executionId, body = {}) => api.post(`/api/assignments/${id}/visits/${executionId}/complete`, body)

// P6-3 평가 (기사 → 화주): 상태 { canRate, targetName, mine, received } / 남기기 { score 1~5, comment? }
export const getAssignmentRating = (id) => api.get(`/api/assignments/${id}/rating`)
export const rateShipper = (id, body) => api.post(`/api/assignments/${id}/rating`, body)
