import api from './axios'

// P3-8: 운송사 ADMIN 의 소속 기사 승인 · 거절 (회사 ADMIN 역할 · 인증이 끝난 회사만, 아니면 403 + 사유 문구)
// status = PENDING(기본) · ACTIVE · REJECTED · LEFT
export const getCompanyMembers = (status = 'PENDING') => api.get('/api/companies/me/members', { params: { status } })
export const approveMember = (id) => api.post(`/api/companies/me/members/${id}/approve`)
export const rejectMember = (id, reason) => api.post(`/api/companies/me/members/${id}/reject`, { reason })
