import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAlertCount, useEquipment, useTransactions } from "../../hooks/useData";
import {
  IconAlert,
  IconBox,
  IconClock,
  IconDashboard,
  IconHistory,
  IconLogout,
  IconMenu,
  IconPeople,
  IconSettings,
} from "../ui/Icons";

const NAV = [
  { to: "/", label: "Dashboard", icon: IconDashboard, end: true },
  { to: "/equipment", label: "Equipment", icon: IconBox },
  { to: "/borrowers", label: "Borrowers", icon: IconPeople },
  { to: "/history", label: "History", icon: IconHistory },
  { to: "/alerts", label: "Alerts", icon: IconAlert },
  { to: "/extension-requests", label: "Extensions", icon: IconClock },
  { to: "/policy", label: "Borrowing policy", icon: IconSettings },
];

const TITLES = {
  "/": "Dashboard",
  "/equipment": "Equipment",
  "/borrowers": "Borrowers",
  "/history": "Borrowing history",
  "/alerts": "Alerts",
  "/extension-requests": "Extension requests",
  "/policy": "Borrowing policy",
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("smartdock-sidebar-collapsed") === "true");
  const location = useLocation();
  const equipmentState = useEquipment();
  const { stats, now } = equipmentState;
  const transactionState = useTransactions(200);
  const { docs: transactions } = transactionState;
  const alertCount = useAlertCount(stats, transactions, now);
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
  const title = TITLES[base] || "SmartDock";
  const email = user?.email || "";

  const toggleSidebar = () => {
    setCollapsed((value) => {
      localStorage.setItem("smartdock-sidebar-collapsed", String(!value));
      return !value;
    });
  };

  return (
    <div className={`shell${collapsed ? " sidebar-collapsed" : ""}`}>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="brand">
          <img src="/logo.jpg" alt="SmartDock" />
          <div className="brand-copy">
            <div className="name">SmartDock</div>
            <div className="role">Administrator</div>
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
              {to === "/alerts" && alertCount > 0 && <span className="badge">{alertCount}</span>}
            </NavLink>
            );
          })}
        </nav>
        <div className="foot">
          Eldroid · Team NullPoint
          <br />
          Project eldroid-nullpoint
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon hamburger" onClick={() => setOpen(true)} aria-label="Open menu">
            <IconMenu />
          </button>
          <div className="page-title">{title}</div>
          <div className="spacer" />
          <div className="who">
            <div className="avatar">{email[0]?.toUpperCase() || "A"}</div>
            <span>{email}</span>
          </div>
          <button className="btn btn-outline btn-sm" onClick={logout}>
            <IconLogout size={18} />
            Log out
          </button>
        </header>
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
    </div>
  );
}
