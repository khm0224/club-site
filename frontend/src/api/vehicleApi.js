import api from './axios'

// 담당: 차량 (기사)
export const getMyVehicles = () => api.get('/api/vehicles/me')
export const registerVehicle = (body) => api.post('/api/vehicles', body)
// 인증 기능 전에 등록한 미승인 차량 재검증
export const verifyVehicle = (id) => api.post(`/api/vehicles/${id}/verify`)
export const changeVehicleStatus =(id, status) => api.patch(`/api/vehicles/${id}/status`, { status })
