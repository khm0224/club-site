import api from './axios'

// 담당: 배차 · 운송 진행 (기사 지원 · 수락, 화주 선정 · 직접 배차)
export const getOpenRequests = (params) => api.get('/api/requests/open', { params })
export const getOpenRequest = (id) => api.get(`/api/requests/open/${id}`)

// P3-3 지원: body { vehicleId?, vehicleUsageType?, message? } → 201 지원서
export const applyRequest = (id, body = {}) => api.post(`/api/requests/${id}/applications`, body)
// 검토 중(PENDING) 지원서만 철회됨 (그 밖은 409)
export const withdrawApplication = (id) => api.post(`/api/applications/${id}/withdraw`)
// 내 지원 목록: { status?(PENDING · SELECTED · REJECTED · WITHDRAWN · CANCELLED), page(1부터), size(최대 50) } → PageResponse<MyApplicationItem>
export const getMyApplications = (params) => api.get('/api/applications/me', { params })

export const getMyAssignments = (params) => api.get('/api/assignments', { params })
export const getCurrentAssignments = () => api.get('/api/assignments/current')
export const getAssignment = (id) => api.get(`/api/assignments/${id}`)
// step: depart(출발) / pickup(상차) / complete(하차). 취소는 사유가 필요해서 cancelAssignment 로
export const changeAssignment = (id, step) => api.post(`/api/assignments/${id}/${step}`)
// P3-6b 기사 출발 전 취소 (ACCEPTED 만): reason 필수 (500자까지) → AssignmentResponse. 요청은 다시 REQUESTED
// 409 = 수락 대기(거절로) · 이미 출발 · 끝남, 404 = 내 배차 아님
export const cancelAssignment = (id, reason) => api.post(`/api/assignments/${id}/cancel`, { reason })
// P3-5 내 수락 대기(PENDING) 배차 (배정 오래된 순) → PendingAssignmentItem[] (배차 칸 평평하게 + source: APPLICATION | DIRECT)
export const getPendingAssignments = () => api.get('/api/assignments/pending')
// P3-5 수락 → AssignmentResponse. 400 · 403 = 조건 실패(배차는 PENDING 그대로), 409 = 이미 수락 대기 아님, 404 = 내 배차 아님
export const acceptAssignment = (id) => api.post(`/api/assignments/${id}/accept`)
// P3-5 거절: reason 필수 (500자까지) → AssignmentResponse. 요청은 다시 REQUESTED, 선정 지원서는 CANCELLED
export const rejectAssignment = (id, reason) => api.post(`/api/assignments/${id}/reject`, { reason })

// ===== 화주 (COMPANY) =====
// P3-4 지원자 목록: { status? } (없으면 전체, PENDING 먼저). 묶음 요청이면 묶음 전체 지원서 → ApplicantItem[]
export const getApplicants = (id, params) => api.get(`/api/requests/${id}/applications`, { params })
// P3-4 선정: body { vehicleId? } (비우면 지원서의 차 → 없으면 조건에 맞는 차) → SelectResponse (배차 PENDING, 기사 수락 필요)
export const selectApplication = (id, body = {}) => api.post(`/api/applications/${id}/select`, body)
// P3-4 거절: reason 필수 (앞뒤 공백 제거, 500자까지) → 지원서
export const rejectApplication = (id, reason) => api.post(`/api/applications/${id}/reject`, { reason })
// P3-5b 직접 배차 후보 (회사 요청 · ADMIN · DISPATCHER 만. 권한 없음 403, 개인 요청 400) → AssignableDriverItem[]
export const getAssignableDrivers = (id) => api.get(`/api/requests/${id}/assignable-drivers`)
// P3-5b 직접 배차: body { driverId, vehicleId? } → 201 DirectAssignResponse (배차 PENDING, 기사 수락 필요)
export const assignDriver = (id, body) => api.post(`/api/requests/${id}/assignments`, body)
// P3-6b 회사 쪽 배차 취소 (출발 전 PENDING · ACCEPTED): reason 필수 (500자까지) → AssignmentResponse
// 403 = 권한 없음(REQUESTER 등), 409 = 이미 출발 · 상태 바뀜
export const cancelCompanyAssignment = (shipmentId, assignmentId, reason) =>
  api.post(`/api/requests/${shipmentId}/assignments/${assignmentId}/cancel`, { reason })

// P4-4 운행 지점: 순서대로 (최초 상차지 → 경유지 → 최종 하차지). current = 지금 처리할 지점
export const getVisits = (id) => api.get(`/api/assignments/${id}/visits`)
export const arriveVisit = (id, executionId) => api.post(`/api/assignments/${id}/visits/${executionId}/arrive`)
// body { receiverName?(하차 지점 필수), memo?, operations?: [{ cargoItemId, operationType, weightKg, quantity }] } (비우면 계획 그대로)
export const completeVisit = (id, executionId, body = {}) => api.post(`/api/assignments/${id}/visits/${executionId}/complete`, body)

// P6-3 평가 (기사 → 화주): 상태 { canRate, targetName, mine, received } / 남기기 { score 1~5, comment? }
export const getAssignmentRating = (id) => api.get(`/api/assignments/${id}/rating`)
export const rateShipper = (id, body) => api.post(`/api/assignments/${id}/rating`, body)
