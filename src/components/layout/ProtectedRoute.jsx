import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Spinner } from "../ui";
import NotAdminPage from "../../pages/NotAdminPage";

export default function ProtectedRoute() {
  const { status } = useAuth();
  if (status === "loading") {
    return (
      <div className="fullscreen-center">
        <Spinner />
      </div>
    );
  }
  if (status === "signedOut") return <Navigate to="/login" replace />;
  if (status === "notAdmin") return <NotAdminPage />;
  return <Outlet />;
}
