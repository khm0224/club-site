import api from './axios'

// 담당: 회원 (인증)
export const login = (email, password) => api.post('/api/auth/login', { email, password })
export const signupCompany = (form) => api.post('/api/auth/signup/company', form)
export const signupPersonal = (form) => api.post('/api/auth/signup/personal', form)
export const signupDriver = (form) => api.post('/api/auth/signup/driver', form)
export const checkEmail = (email) => api.get('/api/auth/check-email', { params: { email } })
