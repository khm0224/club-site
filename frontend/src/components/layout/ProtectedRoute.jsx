import { useSelector } from 'react-redux'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { homeOf } from '../../utils/routes'

// 로그인 + 역할(userType) 확인. role 이 다르면 자기 홈으로 보냅니다.

export default function ProtectedRoute({ role }) {
  const user = useSelector((s) => s.user)
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role && user.userType !== role) return <Navigate to={homeOf(user.userType)} replace />
  return <Outlet />
}
