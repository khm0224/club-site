import api from './axios'

// 담당: 신고 · 제재 (3차 C1). 규칙 · 오류 문구는 docs/테스트/신고_제재_API.md
// 신고하기 (화주 · 기사): body { shipmentAssignmentId, reasonCode, description(10~1000자) } → 201 신고
// 신고당할 사람은 보내지 않음 (서버가 그 배차의 상대방으로 정함)
// 400 = 글자 수 · 사유, 404 = 그 운송의 당사자가 아님, 409 = 수락 전 · 기간 지남 · 이미 신고함, 429 = 하루 한도
export const createReport = (body) => api.post('/api/reports', body)
// 내가 낸 신고 (최근 50건) → ReportItem[]. 내가 신고당한 건은 없음
export const getMyReports = () => api.get('/api/reports/me')
