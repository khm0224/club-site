import api from './axios'

// 담당: 차량 (기사)
export const getMyVehicles = () => api.get('/api/vehicles/me')
export const registerVehicle = (body) => api.post('/api/vehicles', body)
export const changeVehicleStatus = (id, status) => api.patch(`/api/vehicles/${id}/status`, { status })
