import api from './axios'

// P5-4 정기 운송 우선 기사 제안 (기사). 수락하면 바로 배차 확정, 거절하면 요청이 일반 공개 목록에 나타남
export const getMyOffers = () => api.get('/api/offers/me')
export const acceptOffer = (offerId) => api.post(`/api/offers/${offerId}/accept`)
export const rejectOffer = (offerId) => api.post(`/api/offers/${offerId}/reject`)
