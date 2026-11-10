import { createSlice } from '@reduxjs/toolkit'
import api from '../api/axios'

/*
 * 로그인한 회원 (화면 표시 · 역할 확인용). 쿠키에 저장하지 않음 (C4)
 * - 토큰은 서버가 준 httpOnly 쿠키에 있어서 화면이 로그인 여부를 알 수 없음
 *   → 앱이 뜰 때 loadSession() 이 GET /api/users/me 로 물어봄 (새로고침해도 유지)
 * - state.user     : null = 로그인 안 함, { userId, email, name, userType } = 로그인
 * - state.authReady: false = 아직 물어보는 중 (ProtectedRoute · 헤더는 그동안 기다림)
 * 역할(userType)을 서버 응답에서만 받으므로 브라우저에서 값을 고쳐 메뉴를 바꿀 수 없음
 */
const pick = ({ userId, email, name, userType }) => ({ userId, email, name, userType })

const userSlice = createSlice({
  name: 'user',
  initialState: null,
  reducers: {
    // 로그인 · 비밀번호 변경 성공 (서버가 쿠키를 새로 내려 줌) / 앱이 뜰 때 받은 내 정보
    loginSuccess: (_state, action) => pick(action.payload),
    // 내 정보 수정 후 이름 등 화면 표시 정보 갱신
    updateUser: (state, action) => (state ? { ...state, ...action.payload } : state),
    // 쿠키는 서버가 지움 (로그아웃 · 탈퇴 응답의 Max-Age=0). 여기서는 화면 상태만
    logout: () => null,
  },
})

export const { loginSuccess, updateUser, logout } = userSlice.actions

// 로그인 여부를 서버에서 확인했는지
const SESSION_CHECKED = 'user/sessionChecked'
export const authReadyReducer = (state = false, action) =>
  action.type === SESSION_CHECKED || action.type === loginSuccess.type || action.type === logout.type ? true : state

/** 앱이 뜰 때 한 번: 로그인돼 있으면 회원 정보, 아니면(401) null. 서버에 못 닿아도 로그인 안 한 화면으로 */
export const loadSession = () => async (dispatch) => {
  try {
    const res = await api.get('/api/users/me', { skipAuthRedirect: true })
    dispatch(loginSuccess(res.data))
  } catch {
    dispatch({ type: SESSION_CHECKED })
  }
}

export default userSlice.reducer
