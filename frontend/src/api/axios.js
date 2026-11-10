import axios from 'axios'
import { Cookies } from 'react-cookie'

// 모든 API 요청은 이 인스턴스로 보냅니다.
// 서버 응답 형식: { success, data, message }  →  호출한 곳에서는 res.data 를 바로 받습니다.
export const API_SERVER = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

const cookies = new Cookies()

const api = axios.create({
  baseURL: API_SERVER,
  headers: { 'Content-Type': 'application/json' },
})

// 요청마다 쿠키의 토큰을 Authorization 헤더에 붙입니다.
api.interceptors.request.use((config) => {
  const token = cookies.get('accessToken')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 401(토큰 만료·없음)이면 로그인 정보를 지우고 로그인 화면으로 보냅니다.
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const status = err.response?.status
    const url = err.config?.url ?? ''
    // 로그아웃 요청의 401(이미 만료된 토큰)은 화면이 알아서 정리 → 로그인 화면으로 보내지 않음
    const skipRedirect = url.includes('/api/auth/') || url.endsWith('/api/users/me/logout')
    if (status === 401 && !skipRedirect) {
      cookies.remove('accessToken', { path: '/' })
      cookies.remove('user', { path: '/' })
      if (window.location.pathname !== '/login') window.location.href = '/login?expired=1'
    }
    return Promise.reject(err)
  },
)

// 화면에 보여줄 에러 문구
export const errorMessage = (err, fallback = '잠시 후 다시 시도해 주세요.') =>
  err?.response?.data?.message ?? (err?.response ? fallback : '서버에 연결할 수 없습니다. 백엔드가 켜져 있는지 확인해 주세요.')

export default api
