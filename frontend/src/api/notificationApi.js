import api from './axios'

// 담당: 알림함 (P6-2, D). 응답은 { success, data, message } → 호출한 곳에서 res.data
export const getNotifications = (params) => api.get('/api/notifications', { params })
export const getUnreadCount = () => api.get('/api/notifications/unread-count')
export const readNotification = (id) => api.post(`/api/notifications/${id}/read`)
export const readAllNotifications = () => api.post('/api/notifications/read-all')
