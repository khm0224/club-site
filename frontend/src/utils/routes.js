// 역할별 첫 화면 주소 (ProtectedRoute · 헤더 · 로그인에서 같이 씀)
export const homeOf = (userType) => (userType === 'DRIVER' ? '/driver/open' : '/company')
