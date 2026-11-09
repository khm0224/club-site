import { createSlice } from '@reduxjs/toolkit'
import { Cookies } from 'react-cookie'

// 로그인 정보는 쿠키에 저장하고(새로고침 유지), 화면에서는 redux 로 읽습니다.
const cookies = new Cookies()
const COOKIE_OPT = { path: '/', maxAge: 60 * 60 * 2 } // 토큰 유효시간(2시간)과 맞춤

const initialState = cookies.get('user') ?? null // { userId, email, name, userType }

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    loginSuccess: (_state, action) => {
      const { accessToken, ...user } = action.payload
      cookies.set('accessToken', accessToken, COOKIE_OPT)
      cookies.set('user', user, COOKIE_OPT)
      return user
    },
    // 내 정보 수정 후 이름 등 화면 표시 정보 갱신
    updateUser: (state, action) => {
      const user = { ...state, ...action.payload }
      cookies.set('user', user, COOKIE_OPT)
      return user
    },
    logout: () => {
      cookies.remove('accessToken', { path: '/' })
      cookies.remove('user', { path: '/' })
      return null
    },
  },
})

export const { loginSuccess, updateUser, logout } = userSlice.actions
export default userSlice.reducer
