import api from './axios'

// 담당: 신고 · 제재 (3차 C1). 규칙 · 오류 문구는 docs/테스트/신고_제재_API.md
// 신고하기 (화주 · 기사): body { shipmentAssignmentId, reasonCode, description(10~1000자) } → 201 신고
// 신고당할 사람은 보내지 않음 (서버가 그 배차의 상대방으로 정함)
// 400 = 글자 수 · 사유, 404 = 그 운송의 당사자가 아님, 409 = 수락 전 · 기간 지남 · 이미 신고함, 429 = 하루 한도
export const createReport = (body) => api.post('/api/reports', body)
// 내가 낸 신고 (최근 50건) → ReportItem[]. 내가 신고당한 건은 없음
export const getMyReports = () => api.get('/api/reports/me')

// ===== 관리자 (ADMIN) =====
// 신고 목록: { status?('RECEIVED,IN_REVIEW' 처럼 쉼표, 비우면 전체), page(1부터), size(최대 100) } → PageResponse, 오래된 것부터
export const getAdminReports = (params) => api.get('/api/admin/reports', { params })
// 신고 상세 (글 · 양쪽 기록 · 운송 기록). 처리 요청 4개의 응답도 갱신된 상세
export const getAdminReport = (id) => api.get(`/api/admin/reports/${id}`)
// 검토 시작 (접수 → 검토 중, 접수 상태에서만)
export const reviewReport = (id) => api.post(`/api/admin/reports/${id}/review`)
// 기각: memo 필수 (1000자까지)
export const dismissReport = (id, memo) => api.post(`/api/admin/reports/${id}/dismiss`, { memo })
// 제재: { sanctionType(WARNING · SUSPENSION · BAN), reason(당사자에게 보임, 필수 500자), memo?(관리자만), days?(일시 정지 1~90 필수) }
// 영구 정지는 진행 중인 운송이 없을 때만 (409)
export const sanctionReport = (id, body) => api.post(`/api/admin/reports/${id}/sanction`, body)
// 신고 없이 회원에게 바로 제재: { email, sanctionType, reason(500자), days?(일시 정지 1~90 필수) } → 제재 1건. 404 = 없는 이메일, 400 = 관리자, 409 = 이용 불가 계정 · 영구 정지인데 진행 중 운송
export const sanctionUser = (body) => api.post('/api/admin/sanctions', body)
// 제재 목록: { activeOnly?, appealPending?, page, size } → PageResponse, 최근 것부터 (이의 제기 대기는 오래된 것부터)
export const getAdminSanctions = (params) => api.get('/api/admin/sanctions', { params })
// 제재 취소: reason 필수 (1000자까지). 영구 정지를 취소하면 다시 로그인할 수 있음
export const revokeSanction = (id, reason) => api.post(`/api/admin/sanctions/${id}/revoke`, { reason })
// 이의 제기에 답: decision UPHOLD(유지) · REVOKE(취소), reply 필수 (1000자까지, 당사자에게 보임). 답은 한 번
export const replyAppeal = (id, decision, reply) => api.post(`/api/admin/sanctions/${id}/appeal-reply`, { decision, reply })

// ===== 내가 받은 제재 (화주 · 기사) =====
// 내 제재 → SanctionItem[]: { sanctionId, sanctionType, typeLabel, reason, startsAt, endsAt, active, revoked, canAppeal, appealText, appealReply, ... }
// reason 은 본인에게만 보임. 맨 위 "정지 중" 띠는 active 인 일시 정지 중 endsAt 이 가장 늦은 것
export const getMySanctions = () => api.get('/api/sanctions/me')
// 이의 제기 (제재 1건에 한 번): text 10~1000자 → 갱신된 제재 1건. 404 = 남의 제재, 409 = 이미 냄 · 이미 취소됨
export const appealSanction = (id, text) => api.post(`/api/sanctions/${id}/appeal`, { text })
