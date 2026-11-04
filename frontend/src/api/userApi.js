import api from './axios'

// 담당: 회원
export const getMe = () => api.get('/api/users/me')
export const updateMe = (body) => api.patch('/api/users/me', body)
export const changeDrivable = (drivable) => api.patch('/api/drivers/me/drivable', { drivable })
