import { createSlice } from '@reduxjs/toolkit'

const initialState = {
  isLoggedIn: false,
  info: null,
}

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    login(state, action) {
      state.isLoggedIn = true
      state.info = action.payload
    },
    logout(state) {
      state.isLoggedIn = false
      state.info = null
    },
  },
})

export const { login, logout } = userSlice.actions
export default userSlice.reducer
