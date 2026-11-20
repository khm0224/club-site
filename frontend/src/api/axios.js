import axios from 'axios'
import { saveAuthFailure } from '../utils/authFailure'
import { IDLE_HEADER, idleTracker, startIdleTracking } from '../utils/idleTracker'

// 모든 API 요청은 이 인스턴스로 보냅니다.
// 서버 응답 형식: { success, data, message }  →  호출한 곳에서는 res.data 를 바로 받습니다.
export const API_SERVER = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

/*
 * 로그인 토큰은 서버가 준 httpOnly 쿠키(access_token)에 있음 (C3) → 화면은 토큰을 읽지도 저장하지도 않음
 * withCredentials: 브라우저가 그 쿠키를 요청에 붙임 (화면 5173 ↔ 서버 8080 은 포트가 달라 교차 출처)
 * withXSRFToken : 서버가 준 XSRF-TOKEN 쿠키 값을 X-XSRF-TOKEN 헤더로 돌려보냄 (CSRF 방어. 교차 출처라 이 옵션이 있어야 붙음)
 */
const api = axios.create({
  baseURL: API_SERVER,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
  withXSRFToken: true,
})
let authRedirecting = false

// 로그인 시간 연장 판단: 사람의 입력(마우스 · 키보드 · 터치 · 스크롤)을 재다가, 1시간 동안 없었으면 요청에 표시를 달아 보냄.
// 서버는 이 표시가 있는 요청으로는 로그인 시간을 연장하지 않음 (알림 · 자동 새로고침 같은 백그라운드 요청이 로그인을 영원히 늘리지 못하게)
startIdleTracking()
api.interceptors.request.use((config) => {
  if (idleTracker.isIdle()) config.headers[IDLE_HEADER] = '1'
  return config
})

// 401(로그인 안 됨 · 만료)이면 로그인 화면으로. 새로 열리면서 앱이 로그인 상태를 서버에 다시 물어봄 (C4)
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const status = err.response?.status
    const url = err.config?.url ?? ''
    // 보내지 않는 경우: 로그인 · 가입 요청 / 로그아웃(이미 만료된 토큰) / 앱이 뜰 때 로그인 여부 확인(skipAuthRedirect)
    const skipRedirect = err.config?.skipAuthRedirect || url.includes('/api/auth/') || url.endsWith('/api/users/me/logout')
    if (status === 401 && !skipRedirect && window.location.pathname !== '/login' && !authRedirecting) {
      authRedirecting = true
      saveAuthFailure(err)
      window.location.href = '/login?expired=1'
    }
    return Promise.reject(err)
  },
)

// 화면에 보여줄 에러 문구
export const errorMessage = (err, fallback = '잠시 후 다시 시도해 주세요.') =>
  err?.response?.data?.message ?? (err?.response ? fallback : '서버에 연결할 수 없습니다. 백엔드가 켜져 있는지 확인해 주세요.')

export default api
