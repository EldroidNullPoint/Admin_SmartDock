import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useEquipment, useExtensionRequests, useNotifications, useTransactions, useUsers } from "../../hooks/useData";
import { useMaintenance } from "../../hooks/useMaintenance";
import { setMaintenanceMode } from "../../services/maintenanceService";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../../config/maintenance";
import { useToast } from "../../context/ToastContext";
import { SITE } from "../../config/site";
import NotificationsPage from "../../pages/NotificationsPage";
import { ConfirmDialog, LiveClock, Modal } from "../ui";
import {
  IconAlert,
  IconBell,
  IconDashboard,
  IconGrid,
  IconLogout,
  IconLogs,
  IconMenu,
  IconPeople,
  IconShield,
} from "../ui/Icons";

const NAV = [
  { to: "/", label: "Dashboard", icon: IconDashboard, end: true },
  {
    to: "/boxes",
    label: "Box monitoring",
    icon: IconGrid,
    children: [
      { to: "/surveillance", label: "Surveillance" },
      { to: "/equipment", label: "Equipment" },
    ],
  },
  {
    to: "/borrowers",
    label: "Borrowers",
    icon: IconPeople,
    badgeKey: "borrowers",
    children: [
      { to: "/registrations", label: "Registrations", badgeKey: "registrations" },
      { to: "/extension-requests", label: "Extension requests", badgeKey: "extensions" },
      { to: "/overdue", label: "Overdue loans", badgeKey: "overdue" },
      { to: "/history", label: "History" },
    ],
  },
  { to: "/logs", label: "Logs", icon: IconLogs },
  { to: "/reports", label: "Reports", icon: IconAlert },
];

const TITLES = {
  "/": "Dashboard",
  "/equipment": "Equipment",
  "/boxes": "Box monitoring",
  "/borrowers": "Borrowers",
  "/registrations": "Registrations",
  "/history": "Borrowing history",
  "/overdue": "Overdue loans",
  "/incidents": "Incidents",
  "/security-stats": "Security statistics",
  "/surveillance": "24-hour surveillance",
  "/notifications": "Notifications",
  "/notification-settings": "Notification settings",
  "/extension-requests": "Extension requests",
  "/logs": "Logs",
  "/reports": "Borrower reports",
};

export default function AppShell() {
  const { logout } = useAuth();
  const toast = useToast();
  const maintenance = useMaintenance();
  const [maintenanceModal, setMaintenanceModal] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);
  const [graceUntil, setGraceUntil] = useState(0);
  const [graceNow, setGraceNow] = useState(() => Date.now());
  useEffect(() => {
    if (!graceUntil) return undefined;
    const timer = setInterval(() => setGraceNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [graceUntil]);
  const graceRemaining = Math.max(0, Math.ceil((graceUntil - graceNow) / 1000));
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("smartdock-sidebar-collapsed") === "true");
  const location = useLocation();
  const equipmentState = useEquipment();
  const transactionState = useTransactions(200);
  const { docs: extensionRequests } = useExtensionRequests();
  const { docs: notifications } = useNotifications();
  const { docs: users } = useUsers();
  const unreadNotifs = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const pendingRegistrations = useMemo(
    () => users.filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION").length,
    [users],
  );
  const pendingExtensions = useMemo(
    () => extensionRequests.filter((r) => (r.decision || r.status || "").toUpperCase() === "PENDING").length,
    [extensionRequests],
  );
  const badges = {
    borrowers: pendingRegistrations + pendingExtensions + equipmentState.stats.overdue,
    registrations: pendingRegistrations,
    extensions: pendingExtensions,
    overdue: equipmentState.stats.overdue,
  };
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
      if (next) {
        // Safety grace period: the tower polls maintenance every ~10 s and Snek
        // every ~3 s. Wait 20 s before the admin starts opening boxes.
        const until = Date.now() + 20_000;
        setGraceNow(Date.now());
        setGraceUntil(until);
      } else {
        setGraceUntil(0);
      }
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
          {NAV.map(({ to, label, icon, end, badgeKey, children }) => {
            const Icon = icon;
            const badgeCount = badgeKey ? badges[badgeKey] : 0;
            if (children) {
              return (
                <div key={to} className="nav-tree">
                  <div className="nav-parent-row">
                    <NavLink
                      to={to}
                      end={end}
                      className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                      onClick={() => setOpen(false)}
                      title={collapsed ? label : undefined}
                    >
                      <Icon />
                      <span className="nav-label">{label}</span>
                    </NavLink>
                  </div>
                  <div className="nav-sublist">
                    {children.map((sub) => {
                      const subBadge = sub.badgeKey ? badges[sub.badgeKey] : 0;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          className={({ isActive }) => `nav-sublink${isActive ? " active" : ""}`}
                          onClick={() => setOpen(false)}
                        >
                          <span className="nav-label">{sub.label}</span>
                          {subBadge > 0 && <span className="badge">{subBadge}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              );
            }
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                onClick={() => setOpen(false)}
                title={collapsed ? label : undefined}
              >
                <Icon />
                <span className="nav-label">{label}</span>
                {badgeCount > 0 && <span className="badge">{badgeCount}</span>}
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
        <header className={`topbar${notifOpen ? " notif-spotlight" : ""}`}>
          <div className="topbar-island topbar-title-island">
            <button className="btn btn-ghost btn-icon hamburger" onClick={() => setOpen(true)} aria-label="Open menu">
              <IconMenu />
            </button>
            <div className="page-title">{title}</div>
          </div>
          <div className="topbar-island topbar-main-island">
            <LiveClock className="topbar-clock" />
            <div className="spacer" />
            <div className="topbar-actions">
              <button
                type="button"
                className={`topbar-key topbar-notif-btn${notifOpen ? " is-active" : ""}`}
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                title="Notifications"
              >
                <IconBell size={16} />
                {unreadNotifs > 0 && <span className="topbar-notif-badge">{unreadNotifs}</span>}
              </button>
              <button
                type="button"
                className={`topbar-key topbar-maint-btn${maintenance.enabled ? " is-on" : ""}`}
                onClick={() => setMaintenanceModal(true)}
                title={maintenance.enabled ? "Maintenance mode is ON" : "Enable maintenance mode"}
              >
                <IconShield size={15} />
                <span>{maintenance.enabled ? "Maint. ON" : "Maintenance"}</span>
                <span className="topbar-maint-led" aria-hidden="true" />
              </button>
            </div>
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
      {notifOpen && (
        <Modal
          width={860}
          title="Notifications"
          subtitle={`${unreadNotifs} unread · ${notifications.length} total`}
          onClose={() => setNotifOpen(false)}
        >
          <NotificationsPage />
        </Modal>
      )}
      {graceUntil > 0 && (
        <Modal
          title="Maintenance mode is activating"
          subtitle="Please wait before opening or changing items inside the SmartDock boxes."
          onClose={graceRemaining === 0 ? () => setGraceUntil(0) : undefined}
        >
          <div className="card-muted">
            Maintenance mode is enabled and borrower apps are blocked. The tower
            needs a few seconds (polls every ~10 s) to pause all sensor triggers
            and RFID sessions. Wait for this countdown to finish before servicing
            the boxes.
          </div>
          <div style={{ textAlign: "center", margin: "24px 0" }}>
            <div className="mono" style={{ fontSize: 44, fontWeight: 700 }}>
              {graceRemaining}s
            </div>
            <div className="meta">
              {graceRemaining > 0
                ? "Do not open or replace items in the boxes yet."
                : "The tower and camera service are now paused. You may start servicing the boxes."}
            </div>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={graceRemaining > 0}
              onClick={() => setGraceUntil(0)}
            >
              {graceRemaining > 0 ? `Please wait ${graceRemaining}s` : "Start servicing boxes"}
            </button>
          </div>
        </Modal>
      )}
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
