// 역할별 첫 화면 주소 (ProtectedRoute · 헤더 · 로그인에서 같이 씀)
// 관리자(ADMIN)는 정산 관리 화면으로 (P6-1). 예전엔 /company 로 가서 화주 화면 권한에 막혔음
export const homeOf = (userType) => (userType === 'DRIVER' ? '/driver/open' : userType === 'ADMIN' ? '/admin/settlements' : '/company')
