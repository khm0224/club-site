import { useSelector } from 'react-redux'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { homeOf } from '../../utils/routes'
import { Loading } from '../common/ui'

// 로그인 + 역할(userType) 확인. role 이 다르면 자기 홈으로 보냅니다.
// 로그인 여부는 앱이 뜰 때 서버에 물어봄 (C4) → 답이 오기 전에는 기다림 (새로고침할 때 로그인 화면으로 튕기지 않게)

export default function ProtectedRoute({ role }) {
  const user = useSelector((s) => s.user)
  const ready = useSelector((s) => s.authReady)
  const location = useLocation()
  if (!ready) return <Loading />
  // 로그인 뒤 원래 가려던 곳으로 돌아오게: 경로 + 쿼리 + state(예: 메인 요금 확인에서 넘긴 요청 조건)를 함께 넘김
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: location.pathname, search: location.search, state: location.state } }} />
  if (role && user.userType !== role) return <Navigate to={homeOf(user.userType)} replace />
  return <Outlet />
}
