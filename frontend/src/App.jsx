import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/layout/ProtectedRoute'
import CompanyLayout from './components/layout/CompanyLayout'
import DriverLayout from './components/layout/DriverLayout'

import MainPage from './pages/MainPage'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import NotFoundPage from './pages/NotFoundPage'

import DashboardPage from './pages/company/DashboardPage'
import RequestCreatePage from './pages/company/RequestCreatePage'
import RequestListPage from './pages/company/RequestListPage'
import RequestDetailPage from './pages/company/RequestDetailPage'
import CompanyMyInfoPage from './pages/company/MyInfoPage'
import CompanyVerifyPage from './pages/company/VerifyPage'

import OpenRequestListPage from './pages/driver/OpenRequestListPage'
import OpenRequestDetailPage from './pages/driver/OpenRequestDetailPage'
import OngoingPage from './pages/driver/OngoingPage'
import MyAssignmentsPage from './pages/driver/MyAssignmentsPage'
import VehiclesPage from './pages/driver/VehiclesPage'
import DriverVerifyPage from './pages/driver/VerifyPage'

export default function App() {
  return (
    <Routes>
      {/* ===== 공통 (회원 담당) ===== */}
      <Route path="/" element={<MainPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* ===== 회사 · 화주 (운송 요청 담당) ===== */}
      <Route element={<ProtectedRoute role="COMPANY" />}>
        <Route path="/company" element={<CompanyLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="requests/new" element={<RequestCreatePage />} />
          <Route path="requests" element={<RequestListPage />} />
          <Route path="requests/:id" element={<RequestDetailPage />} />
          <Route path="me" element={<CompanyMyInfoPage />} />
          <Route path="verify" element={<CompanyVerifyPage />} />
        </Route>
      </Route>

      {/* ===== 기사 (배차 · 운송 진행 / 차량 담당) ===== */}
      <Route element={<ProtectedRoute role="DRIVER" />}>
        <Route path="/driver" element={<DriverLayout />}>
          <Route index element={<Navigate to="open" replace />} />
          <Route path="open" element={<OpenRequestListPage />} />
          <Route path="open/:id" element={<OpenRequestDetailPage />} />
          <Route path="ongoing" element={<OngoingPage />} />
          <Route path="history" element={<MyAssignmentsPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="verify" element={<DriverVerifyPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
