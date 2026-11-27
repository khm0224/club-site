import api from './axios'

// 담당: 수금 (fee 브랜치) — 화주 · 착불 수하인이 플랫폼에 낸 돈
// 관리자: { status: 'WAITING'(기본) | 'PAID', page, size } → PageResponse<AdminPaymentItem>
export const getAdminPayments = (params) => api.get('/api/admin/payments', { params })
// 관리자: 입금 확인 (선불 묶음은 한 번에)
export const confirmPayment = (shipmentId) => api.post(`/api/admin/payments/${shipmentId}/confirm`)
// 착불 청구 링크 (로그인 없음)
export const getPublicPayment = (token) => api.get(`/api/public/payments/${token}`, { skipRedirect: true })
