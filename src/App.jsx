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
import IncidentsPage from "./pages/IncidentsPage";
import SecurityStatsPage from "./pages/SecurityStatsPage";
import SurveillancePage from "./pages/SurveillancePage";
import LogsPage from "./pages/LogsPage";
import ReportsPage from "./pages/ReportsPage";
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
          <Route path="registrations" element={<BorrowersPage initialTab="registrations" />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="incidents" element={<IncidentsPage />} />
          <Route path="security-stats" element={<SecurityStatsPage />} />
          <Route path="surveillance" element={<SurveillancePage />} />
          <Route path="logs" element={<LogsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="extension-requests" element={<BorrowersPage initialTab="extensions" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
