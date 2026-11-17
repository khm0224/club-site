import api from './axios'

// 담당: 회원 (인증)
export const login = (email, password) => api.post('/api/auth/login', { email, password })
export const signupCompany = (form) => api.post('/api/auth/signup/company', form)
export const signupPersonal = (form) => api.post('/api/auth/signup/personal', form)
export const signupDriver = (form) => api.post('/api/auth/signup/driver', form)
export const checkEmail = (email) => api.get('/api/auth/check-email', { params: { email } })
export const recognizeLicense = (file, signal) => api.post('/api/auth/license/recognize', file, {
  headers: { 'Content-Type': file.type }, timeout: 40000, signal,
})
// 약관 · 개인정보 원문 (S4, 비로그인). type = 'terms' | 'privacy' → { type, version, content(마크다운) }
export const getPolicy = (type) => api.get(`/api/policies/${type}`)
// 비밀번호 재설정 (S3). 인증번호는 응답에 없음 (실제로는 문자, 시연은 서버 콘솔)
export const requestPasswordReset = (email, phone) => api.post('/api/auth/password-reset/request', { email, phone })
export const confirmPasswordReset = (body) => api.post('/api/auth/password-reset/confirm', body)
