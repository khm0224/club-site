import api from './axios'

// 담당: 회원
export const getMe = () => api.get('/api/users/me')
export const updateMe = (body) => api.patch('/api/users/me', body)
// 서버에서 토큰 버전을 올려 모든 기기의 토큰을 무효로 (S5). 실패해도 화면 로그아웃은 진행
export const logoutMe = () => api.post('/api/users/me/logout')
// 비밀번호 변경 (S3): 응답 = 로그인 응답과 같은 모양 (새 토큰) → loginSuccess 로 쿠키 교체
export const changePassword = (currentPassword, newPassword) => api.patch('/api/users/me/password', { currentPassword, newPassword })
// 회원 탈퇴 (S6): 성공하면 서버가 모든 토큰을 무효로 함 → 화면은 쿠키를 지움. 비밀번호 틀림 · 진행 중 운송은 400
export const withdrawMe = (password) => api.post('/api/users/me/withdraw', { password })
export const changeDrivable = (drivable) => api.patch('/api/drivers/me/drivable', { drivable })
