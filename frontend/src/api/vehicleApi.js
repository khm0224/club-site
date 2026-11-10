import api from './axios'

// 담당: 차량 (기사)
export const getMyVehicles = () => api.get('/api/vehicles/me')
export const registerVehicle = (body) => api.post('/api/vehicles', body)
// 인증 기능 전에 등록한 미승인 차량 재검증
export const verifyVehicle = (id) => api.post(`/api/vehicles/${id}/verify`)
export const changeVehicleStatus =(id, status) => api.patch(`/api/vehicles/${id}/status`, { status })
// P3-7: 리프트 · 적재함 크기 수정 { hasLift, cargoLengthCm, cargoWidthCm, cargoHeightCm } (보낸 값으로 통째로 바꿈, 비우면 null)
export const updateVehicleDetails = (id, body) => api.patch(`/api/vehicles/${id}/details`, body)
