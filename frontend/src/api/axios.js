import axios from 'axios'

// 백엔드(Spring) 주소. .env에 VITE_API_URL로 바꿀 수 있음
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080',
  headers: {
    'Content-Type': 'application/json',
  },
})

export default api
