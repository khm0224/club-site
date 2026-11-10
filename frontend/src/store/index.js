import { configureStore } from '@reduxjs/toolkit'
import userReducer, { authReadyReducer, loadSession } from './userSlice'

const store = configureStore({
  reducer: {
    user: userReducer,
    authReady: authReadyReducer,
  },
})

// 앱이 뜰 때 한 번: 서버에 로그인 여부를 물어봄 (C4)
store.dispatch(loadSession())

export default store
