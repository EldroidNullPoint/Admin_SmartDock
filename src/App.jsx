import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import AppShell from "./components/layout/AppShell";
import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import EquipmentPage from "./pages/EquipmentPage";
import BoxesPage from "./pages/BoxesPage";
import BorrowersPage from "./pages/BorrowersPage";
import HistoryPage from "./pages/HistoryPage";
import OverduePage from "./pages/OverduePage";
import IncidentsPage from "./pages/IncidentsPage";
import SecurityStatsPage from "./pages/SecurityStatsPage";
import SurveillancePage from "./pages/SurveillancePage";
import NotificationsPage from "./pages/NotificationsPage";
import NotificationSettingsPage from "./pages/NotificationSettingsPage";
import ExtensionRequestsPage from "./pages/ExtensionRequestsPage";
import BorrowingPolicyPage from "./pages/BorrowingPolicyPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route path="boxes" element={<BoxesPage />} />
          <Route path="borrowers" element={<BorrowersPage />} />
          <Route path="borrowers/:uid" element={<BorrowersPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="overdue" element={<OverduePage />} />
          <Route path="incidents" element={<IncidentsPage />} />
          <Route path="security-stats" element={<SecurityStatsPage />} />
          <Route path="surveillance" element={<SurveillancePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="notification-settings" element={<NotificationSettingsPage />} />
          <Route path="extension-requests" element={<ExtensionRequestsPage />} />
          <Route path="policy" element={<BorrowingPolicyPage />} />
          <Route path="alerts" element={<Navigate to="/overdue" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
