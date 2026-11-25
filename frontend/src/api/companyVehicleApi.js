import api from './axios'
import { matchesVehicleConditions } from '../utils/vehicleConditions'

export const getCompanyVehicles = () => api.get('/api/companies/me/vehicles')
export const getCompanyVehicleSchedule = (id, params, signal) => api.get(`/api/companies/me/vehicles/${id}/schedule`, { params, signal })
export const approveCompanyVehicle = id => api.post(`/api/companies/me/vehicles/${id}/approve`)
export const getAvailableCompanyVehicles = async body => {
  const response = await api.post('/api/companies/me/vehicles/available', body)
  return { ...response, data: response.data.filter(vehicle => matchesVehicleConditions(vehicle, body)) }
}
export const createCompanyVehicle = body => api.post('/api/companies/me/vehicles', body)
export const updateCompanyVehicle = (id, body) => api.put(`/api/companies/me/vehicles/${id}`, body)
export const getVehicleReturnPreview = (body, signal) => api.post('/api/requests/vehicle-return-preview', body, { signal })
export const getVehicleLoan = (id, signal) => api.get(`/api/requests/${id}/vehicle-loan`, { signal })
export const actVehicleLoan = (id, action, reason) => api.post(`/api/requests/${id}/vehicle-loan/${action}`, { reason })
export const getMyVehicleLoans = signal => api.get('/api/assignments/vehicle-loans', { signal })
