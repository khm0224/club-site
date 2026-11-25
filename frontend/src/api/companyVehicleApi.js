import api from './axios'

export const getCompanyVehicles = () => api.get('/api/companies/me/vehicles')
export const getCompanyVehicleSchedule = (id, params, signal) => api.get(`/api/companies/me/vehicles/${id}/schedule`, { params, signal })
export const approveCompanyVehicle = id => api.post(`/api/companies/me/vehicles/${id}/approve`)
export const getAvailableCompanyVehicles = body => api.post('/api/companies/me/vehicles/available', body)
export const createCompanyVehicle = body => api.post('/api/companies/me/vehicles', body)
export const updateCompanyVehicle = (id, body) => api.put(`/api/companies/me/vehicles/${id}`, body)
