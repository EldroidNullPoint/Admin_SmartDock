import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAlertCount, useEquipment, useIncidentReviews, useTransactions } from "../../hooks/useData";
import { useMaintenance } from "../../hooks/useMaintenance";
import { setMaintenanceMode } from "../../services/maintenanceService";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../../config/maintenance";
import { useToast } from "../../context/ToastContext";
import { SITE } from "../../config/site";
import { ConfirmDialog } from "../ui";
import {
  IconBell,
  IconBox,
  IconClock,
  IconDashboard,
  IconHistory,
  IconLogout,
  IconMenu,
  IconPeople,
  IconSettings,
  IconShield,
} from "../ui/Icons";

const NAV = [
  { to: "/", label: "Dashboard", icon: IconDashboard, end: true },
  { to: "/equipment", label: "Equipment", icon: IconBox },
  { to: "/borrowers", label: "Borrowers", icon: IconPeople },
  { to: "/history", label: "History", icon: IconHistory },
  { to: "/incidents", label: "Incidents", icon: IconShield },
  { to: "/surveillance", label: "Surveillance", icon: IconClock },
  { to: "/notifications", label: "Notifications", icon: IconBell },
  { to: "/policy", label: "Borrowing policy", icon: IconSettings },
];

const TITLES = {
  "/": "Dashboard",
  "/equipment": "Equipment",
  "/boxes": "Box monitoring",
  "/borrowers": "Borrowers",
  "/history": "Borrowing history",
  "/overdue": "Overdue loans",
  "/incidents": "Incidents",
  "/security-stats": "Security statistics",
  "/surveillance": "24-hour surveillance",
  "/notifications": "Notifications",
  "/notification-settings": "Notification settings",
  "/extension-requests": "Extension requests",
  "/policy": "Borrowing policy",
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const maintenance = useMaintenance();
  const [maintenanceModal, setMaintenanceModal] = useState(false);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("smartdock-sidebar-collapsed") === "true");
  const location = useLocation();
  const equipmentState = useEquipment();
  const { now } = equipmentState;
  const transactionState = useTransactions(200);
  const { docs: transactions } = transactionState;
  const { docs: incidentReviews } = useIncidentReviews();
  const archivedIncidentKeys = useMemo(
    () => new Set(incidentReviews.filter((review) => review.archived).map((review) => review.id)),
    [incidentReviews],
  );
  const alertCount = useAlertCount(transactions, now, archivedIncidentKeys);
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateOnline = () => setBrowserOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const cloudError = equipmentState.error || transactionState.error;
  const usingCache = equipmentState.fromCache || transactionState.fromCache;
  const cloudState = !browserOnline ? "offline" : cloudError ? "error" : usingCache ? "syncing" : "live";
  const syncTimes = [equipmentState.lastSyncedAt, transactionState.lastSyncedAt].filter(Boolean);
  const lastSyncedAt = syncTimes.length ? Math.min(...syncTimes) : null;

  const base = "/" + (location.pathname.split("/")[1] || "");
  const title = TITLES[base] || SITE.name;
  const email = user?.email || "";

  const toggleSidebar = () => {
    setCollapsed((value) => {
      localStorage.setItem("smartdock-sidebar-collapsed", String(!value));
      return !value;
    });
  };

  const applyMaintenance = async () => {
    setMaintenanceBusy(true);
    try {
      const next = !maintenance.enabled;
      await setMaintenanceMode(next, maintenance.message || MAINTENANCE_DEFAULT_MESSAGE);
      toast.success(next ? "Maintenance mode enabled." : "Maintenance mode disabled.");
      setMaintenanceModal(false);
    } catch (error) {
      toast.error(error?.message || "Could not change maintenance mode.");
    } finally {
      setMaintenanceBusy(false);
    }
  };

  return (
    <div className={`shell${collapsed ? " sidebar-collapsed" : ""}`}>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="brand">
          <img src="/logo.png" alt={SITE.name} />
          <div className="brand-copy">
            <div className="name">{SITE.name}</div>
            <div className="role">{SITE.roleLabel}</div>
          </div>
          <button
            className="btn btn-ghost btn-icon sidebar-toggle"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <IconMenu />
          </button>
        </div>
        <nav>
          {NAV.map(({ to, label, icon, end }) => {
            const Icon = icon;
            return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              onClick={() => setOpen(false)}
            >
              <Icon />
              <span className="nav-label">{label}</span>
              {to === "/incidents" && alertCount > 0 && <span className="badge">{alertCount}</span>}
            </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <button
            type="button"
            className="nav-link sidebar-logout"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
          >
            <IconLogout />
            <span className="nav-label">Log out</span>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon hamburger" onClick={() => setOpen(true)} aria-label="Open menu">
            <IconMenu />
          </button>
          <div className="page-title">{title}</div>
          <div className="spacer" />
          <button
            className={`btn btn-sm ${maintenance.enabled ? "btn-danger" : "btn-outline"}`}
            onClick={() => setMaintenanceModal(true)}
            title={maintenance.enabled ? "Maintenance mode is ON" : "Enable maintenance mode"}
          >
            <IconShield size={18} />
            {maintenance.enabled ? "Maintenance ON" : "Maintenance"}
          </button>
          <div className="who">
            <div className="avatar">{email[0]?.toUpperCase() || "A"}</div>
            <span>{email}</span>
          </div>
        </header>
        {maintenance.enabled && (
          <div className="connection-banner error" role="status">
            <div>
              <strong>Maintenance mode is ON</strong>
              <span> Borrower apps are blocked and tower alerts are suppressed while items are added or replaced.</span>
            </div>
          </div>
        )}
        {cloudState !== "live" && (
          <div className={`connection-banner ${cloudState}`} role={cloudState === "error" ? "alert" : "status"}>
            <div>
              <strong>
                {cloudState === "offline" && "Browser offline"}
                {cloudState === "error" && "Cloud data unavailable"}
                {cloudState === "syncing" && "Connecting to Firestore"}
              </strong>
              <span>
                {cloudState === "offline" && " Data shown may be stale."}
                {cloudState === "error" && " Live updates have stopped; data shown may be stale."}
                {cloudState === "syncing" && " Showing cached data, if available."}
                {lastSyncedAt ? ` Last confirmed sync: ${new Date(lastSyncedAt).toLocaleString()}.` : " No server sync confirmed in this browser yet."}
              </span>
            </div>
            <button className="btn btn-outline btn-sm" onClick={() => window.location.reload()}>
              Retry
            </button>
          </div>
        )}
        <main className="content">
          <Outlet />
        </main>
      </div>
      {maintenanceModal && (
        <ConfirmDialog
          title={maintenance.enabled ? "Disable maintenance mode?" : "Enable maintenance mode?"}
          message={
            maintenance.enabled
              ? "Borrower apps will become available again and tower alerts will resume."
              : "Borrower apps will show a maintenance page and tower alerts will not be recorded as incidents while administrators add or replace items."
          }
          confirmLabel={maintenance.enabled ? "Disable maintenance" : "Enable maintenance"}
          danger={!maintenance.enabled}
          busy={maintenanceBusy}
          onClose={() => setMaintenanceModal(false)}
          onConfirm={applyMaintenance}
        />
      )}
    </div>
  );
}
