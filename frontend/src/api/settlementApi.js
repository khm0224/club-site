import api from './axios'

// 담당: 정산 (P6-1)
// 기사: 내 정산 { page(1부터), size(최대 50) } → PageResponse<SettlementResponse>
export const getMySettlements = (params) => api.get('/api/settlements/me', { params })
// 기사: 내 정산 전체 합계 (D-30) → { waitingAmount, waitingCount, pendingCount, confirmedCount, onHoldCount, paidAmount, paidCount, cancelledCount, totalCount }
export const getMySettlementSummary = () => api.get('/api/settlements/me/summary')

// 관리자: { status?('PENDING,CONFIRMED' 처럼 쉼표), page, size }
export const getAdminSettlements = (params) => api.get('/api/admin/settlements', { params })
// action: confirm(확정) / pay(지급) / hold(보류, 사유 필수) / cancel(취소, 사유 필수)
export const changeSettlement = (id, action, reason) =>
  api.post(`/api/admin/settlements/${id}/${action}`, reason == null ? undefined : { reason })
// 확정 전 운임 고치기 → 수수료 · 지급액 다시 계산
export const changeSettlementFare = (id, fareAmount) => api.post(`/api/admin/settlements/${id}/fare`, { fareAmount })
