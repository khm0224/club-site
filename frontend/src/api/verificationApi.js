import api from './axios'

// 담당: 회원 인증 (VERIFICATION_ROADMAP.md 6장)
// 인증 신청은 거절이어도 HTTP 200 → 화면은 res.data.status (APPROVED | REJECTED) 로 분기
export const getMyVerification = () => api.get('/api/verifications/me')
export const requestPhoneCode = (phone) => api.post('/api/verifications/phone/request', { phone })
export const confirmPhoneCode = (phone, code) => api.post('/api/verifications/phone/confirm', { phone, code })
export const applyDriverVerification = (body) => api.post('/api/verifications/driver', body)
export const applyCompanyVerification = (body) => api.post('/api/verifications/company', body)
