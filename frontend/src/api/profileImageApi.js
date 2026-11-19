import api, { API_SERVER } from './axios'

// 담당: 기사 프로필 사진 (3차 A1, D). 화면은 임시 → 나중에 C 가 다듬음
// 서버 규칙: JPG · PNG, 10MB 이하 → 서버가 512px JPEG 로 바꿔 저장 (바꾸면 예전 사진은 서버가 지움)
export const PROFILE_IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const PROFILE_IMAGE_TYPES = ['image/jpeg', 'image/png']

// form-data 의 file 칸으로 보냄. axios 기본 Content-Type(JSON)이면 FormData 를 JSON 으로 바꿔 버려서 multipart 로 지정
// (boundary 는 브라우저가 붙임)
export const uploadProfileImage = (file) => {
  const form = new FormData()
  form.append('file', file)
  return api.post('/api/drivers/me/profile-image', form, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export const deleteProfileImage = () => api.delete('/api/drivers/me/profile-image')

// 서버가 주는 주소(/api/files/profile/...)는 서버 기준 → <img src> 에 쓰려면 서버 주소를 붙임. 사진 없으면 null
// 로그인 쿠키(경로 /api)가 같이 가서 로그인한 사람만 보임
export const profileImageSrc = (url) => (url ? `${API_SERVER}${url}` : null)
