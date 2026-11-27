import api from './axios'

// 관리자 통계: { days: 7 | 30 | 90 } → { days, from, to, daily[], kpi, funnel, paymentMethods[], regions[], members }
export const getAdminStats = (days) => api.get('/api/admin/stats', { params: { days } })
