import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/layout/ProtectedRoute'
import { Loading } from './components/common/ui'
import ErrorBoundary from './components/common/ErrorBoundary'

// 첫 화면(메인)은 바로 불러오고, 나머지 화면은 들어갈 때 따로 받는다 (첫 로딩 용량 줄이기).
// 주소(Route path)와 화면 연결은 그대로.
import MainPage from './pages/MainPage'
const LoginPage = lazy(() => import('./pages/LoginPage'))
const SignupPage = lazy(() => import('./pages/SignupPage'))
const PasswordResetPage = lazy(() => import('./pages/PasswordResetPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

const CompanyLayout = lazy(() => import('./components/layout/CompanyLayout'))
const DashboardPage = lazy(() => import('./pages/company/DashboardPage'))
const RequestCreatePage = lazy(() => import('./pages/company/RequestCreatePage'))
const RequestListPage = lazy(() => import('./pages/company/RequestListPage'))
const RequestDetailPage = lazy(() => import('./pages/company/RequestDetailPage'))
const CompanyMyInfoPage = lazy(() => import('./pages/company/MyInfoPage'))
const CompanyVerifyPage = lazy(() => import('./pages/company/VerifyPage'))
const CompanyMembersPage = lazy(() => import('./pages/company/MembersPage'))
const CompanyVehiclesPage = lazy(() => import('./pages/company/CompanyVehiclesPage'))
const CompanyVehiclesLayout = lazy(() => import('./pages/company/CompanyVehiclesLayout'))
const CompanyVehicleRegisterPage = lazy(() => import('./pages/company/CompanyVehicleRegisterPage'))
const CompanyVehicleDetailPage = lazy(() => import('./pages/company/CompanyVehicleDetailPage'))
const RecurringCreatePage = lazy(() => import('./pages/company/RecurringCreatePage'))
const RecurringListPage = lazy(() => import('./pages/company/RecurringListPage'))

const DriverLayout = lazy(() => import('./components/layout/DriverLayout'))
const OpenRequestListPage = lazy(() => import('./pages/driver/OpenRequestListPage'))
const OpenRequestDetailPage = lazy(() => import('./pages/driver/OpenRequestDetailPage'))
const MyApplicationsPage = lazy(() => import('./pages/driver/MyApplicationsPage'))
const OngoingPage = lazy(() => import('./pages/driver/OngoingPage'))
const OffersPage = lazy(() => import('./pages/driver/OffersPage'))
const MyAssignmentsPage = lazy(() => import('./pages/driver/MyAssignmentsPage'))
const VehiclesPage = lazy(() => import('./pages/driver/VehiclesPage'))
const VehicleRegisterPage = lazy(() => import('./pages/driver/VehicleRegisterPage'))
const DriverVerifyPage = lazy(() => import('./pages/driver/VerifyPage'))
const SettlementsPage = lazy(() => import('./pages/driver/SettlementsPage'))
const AdminLayout = lazy(() => import('./components/layout/AdminLayout'))
const AdminHomePage = lazy(() => import('./pages/admin/AdminHomePage'))
const AdminSettlementsPage = lazy(() => import('./pages/admin/AdminSettlementsPage'))
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'))
const AdminStatsPage = lazy(() => import('./pages/admin/AdminStatsPage'))
const PublicPaymentPage = lazy(() => import('./pages/PublicPaymentPage')) // fee: 착불 청구 링크 (로그인 없음)
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'))
const AdminReportDetailPage = lazy(() => import('./pages/admin/AdminReportDetailPage'))
const AdminSanctionsPage = lazy(() => import('./pages/admin/AdminSanctionsPage'))
const ReportsPage = lazy(() => import('./pages/shared/ReportsPage')) // 화주 · 기사 공용 (내 신고 · 제재)

export default function App() {
  return (
    // 메인 · 로그인 · 가입 화면용 바깥 안전망 (화주 · 기사 화면은 레이아웃 안에서 본문만 따로 감쌈)
    <ErrorBoundary>
    <Suspense fallback={<Loading />}>
    <Routes>
      {/* ===== 공통 (회원 담당) ===== */}
      <Route path="/" element={<MainPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/password-reset" element={<PasswordResetPage />} />

      {/* ===== 회사 · 화주 (운송 요청 담당) ===== */}
      <Route element={<ProtectedRoute role="COMPANY" />}>
        <Route path="/company" element={<CompanyLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="requests/new" element={<RequestCreatePage />} />
          <Route path="requests" element={<RequestListPage />} />
          <Route path="requests/:id" element={<RequestDetailPage />} />
          <Route path="requests/:id/recurring" element={<RecurringCreatePage />} />
          <Route path="recurring" element={<RecurringListPage />} />
          <Route path="members" element={<CompanyMembersPage />} />
          <Route path="vehicles" element={<CompanyVehiclesLayout />}>
            <Route index element={<CompanyVehiclesPage />} />
            <Route path="new" element={<CompanyVehicleRegisterPage key="new" />} />
            <Route path=":id/edit" element={<CompanyVehicleRegisterPage key="edit" />} />
            <Route path=":id" element={<CompanyVehicleDetailPage />} />
          </Route>
          {/* 회사 정보는 내 정보 > 회사 탭으로 옮김. 예전 주소는 그리로 */}
          <Route path="info" element={<Navigate to="/company/me?tab=company" replace />} />
          <Route path="me" element={<CompanyMyInfoPage />} />
          <Route path="verify" element={<CompanyVerifyPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* ===== 기사 (배차 · 운송 진행 / 차량 담당) ===== */}
      <Route element={<ProtectedRoute role="DRIVER" />}>
        <Route path="/driver" element={<DriverLayout />}>
          <Route index element={<Navigate to="open" replace />} />
          <Route path="open" element={<OpenRequestListPage />} />
          <Route path="open/:id" element={<OpenRequestDetailPage />} />
          <Route path="applications" element={<MyApplicationsPage />} />
          <Route path="offers" element={<OffersPage />} />
          <Route path="ongoing" element={<OngoingPage />} />
          <Route path="history" element={<MyAssignmentsPage />} />
          <Route path="settlements" element={<SettlementsPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="vehicles/new" element={<VehicleRegisterPage />} />
          <Route path="verify" element={<DriverVerifyPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* ===== 플랫폼 관리자 (정산 P6-1 · 신고 · 제재 3차 C1) ===== */}
      <Route element={<ProtectedRoute role="ADMIN" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminHomePage />} />
          <Route path="payments" element={<AdminPaymentsPage />} />
          <Route path="stats" element={<AdminStatsPage />} />
          <Route path="settlements" element={<AdminSettlementsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reports/:id" element={<AdminReportDetailPage />} />
          <Route path="sanctions" element={<AdminSanctionsPage />} />
        </Route>
      </Route>

      <Route path="/pay/:token" element={<PublicPaymentPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
    </ErrorBoundary>
  )
}
