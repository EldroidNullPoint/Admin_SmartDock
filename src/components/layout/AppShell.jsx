import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useEquipment, useExtensionRequests, useTransactions, useUsers } from "../../hooks/useData";
import { useMaintenance } from "../../hooks/useMaintenance";
import {
  cancelMaintenanceSchedule,
  endMaintenanceNow,
  scheduleMaintenance,
  setMaintenanceMode,
} from "../../services/maintenanceService";
import {
  MAINTENANCE_DEFAULT_MESSAGE,
  defaultMaintenanceAnnouncement,
} from "../../config/maintenance";
import { useToast } from "../../context/ToastContext";
import { SITE } from "../../config/site";
import { ConfirmDialog, LiveClock, Modal } from "../ui";
import {
  IconAlert,
  IconBox,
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
  { to: "/equipment", label: "Items", icon: IconBox },
  {
    to: "/boxes",
    label: "Box monitoring",
    icon: IconGrid,
    children: [{ to: "/surveillance", label: "Surveillance" }],
  },
  {
    to: "/borrowers",
    label: "Borrowers",
    icon: IconPeople,
    badgeKey: "borrowers",
    children: [
      { to: "/registrations", label: "Registrations", badgeKey: "registrations" },
      { to: "/extension-requests", label: "Extension requests", badgeKey: "extensions" },
      { to: "/history", label: "History" },
    ],
  },
  { to: "/logs", label: "Logs", icon: IconLogs },
  { to: "/reports", label: "Reports", icon: IconAlert },
];

const TITLES = {
  "/": "Dashboard",
  "/equipment": "Items",
  "/boxes": "Box monitoring",
  "/borrowers": "Borrowers",
  "/registrations": "Registrations",
  "/history": "Borrowing history",
  "/incidents": "Incidents",
  "/security-stats": "Security statistics",
  "/surveillance": "24-hour surveillance",
  "/extension-requests": "Extension requests",
  "/logs": "Logs",
  "/reports": "Borrower reports",
};

// One-line description under the page title. Pages that render their own heading
// (History, Reports, Surveillance) are left out so they keep their live counts.
const SUBTITLES = {
  "/": "Live status of every box, borrower and device.",
  "/equipment": "Every item, its box, status and current borrower.",
  "/boxes": "Lock, sensor and heartbeat state for each box in the tower.",
  "/borrowers": "Borrower accounts, RFID cards and current loans.",
  "/registrations": "New accounts waiting for approval.",
  "/incidents": "Tower and camera alerts that need a review.",
  "/security-stats": "Incident counts by hour for the selected date.",
  "/extension-requests": "Requests from borrowers for more time on a loan.",
  "/logs": "Raw tower and system events, newest first.",
};

export default function AppShell() {
  const { logout } = useAuth();
  const toast = useToast();
  const maintenance = useMaintenance();
  const [maintenanceModal, setMaintenanceModal] = useState(false);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);
  const [maintStart, setMaintStart] = useState("");
  const [maintEnd, setMaintEnd] = useState("");
  const [maintMsg, setMaintMsg] = useState("");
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
  const { docs: users } = useUsers();
  const pendingRegistrations = useMemo(
    () => users.filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION").length,
    [users],
  );
  const pendingExtensions = useMemo(
    () => extensionRequests.filter((r) => (r.decision || r.status || "").toUpperCase() === "PENDING").length,
    [extensionRequests],
  );
  const badges = {
    borrowers: pendingRegistrations + pendingExtensions,
    registrations: pendingRegistrations,
    extensions: pendingExtensions,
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

  const toLocalInput = (ms) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openMaintenanceModal = () => {
    const now = Date.now();
    const upcomingStart = maintenance.scheduledStartAt > now ? maintenance.scheduledStartAt : 0;
    const upcomingEnd = upcomingStart && maintenance.scheduledEndAt > upcomingStart ? maintenance.scheduledEndAt : 0;
    const defaultStart = new Date(now + 30 * 60 * 1000);
    defaultStart.setSeconds(0, 0);
    setMaintStart(toLocalInput(upcomingStart || defaultStart.getTime()));
    setMaintEnd(upcomingEnd ? toLocalInput(upcomingEnd) : "");
    setMaintMsg("");
    setMaintenanceModal(true);
  };

  const parseLocalInput = (value) => {
    if (!value) return 0;
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  };

  const submitSchedule = async () => {
    const startAt = parseLocalInput(maintStart);
    const endAt = parseLocalInput(maintEnd);
    if (!startAt) {
      toast.error("Choose a valid maintenance start date and time.");
      return;
    }
    if (endAt && endAt <= startAt) {
      toast.error("The maintenance end time must be after the start time.");
      return;
    }
    if (endAt && endAt <= Date.now()) {
      toast.error("The maintenance end time is already in the past.");
      return;
    }
    setMaintenanceBusy(true);
    try {
      const result = await scheduleMaintenance({
        startAt,
        endAt,
        message:
          maintMsg.trim() ||
          defaultMaintenanceAnnouncement(startAt, endAt),
      });
      const startsNow = startAt <= Date.now() + 15_000;
      toast.success(
        startsNow
          ? "Maintenance scheduled and announcement sent. It will activate within a few seconds."
          : `Maintenance scheduled for ${new Date(startAt).toLocaleString()} and announced to borrowers.`,
      );
      setMaintenanceModal(false);
      if (startsNow) {
        const until = Date.now() + 20_000;
        setGraceNow(Date.now());
        setGraceUntil(until);
      }
      return result;
    } catch (error) {
      toast.error(error?.message || "Could not schedule maintenance.");
    } finally {
      setMaintenanceBusy(false);
    }
  };

  const cancelSchedule = async () => {
    setMaintenanceBusy(true);
    try {
      await cancelMaintenanceSchedule();
      toast.success("Scheduled maintenance cancelled.");
      setMaintenanceModal(false);
    } catch (error) {
      toast.error(error?.message || "Could not cancel the maintenance schedule.");
    } finally {
      setMaintenanceBusy(false);
    }
  };

  const applyMaintenance = async (forceValue) => {
    setMaintenanceBusy(true);
    try {
      const next = typeof forceValue === "boolean" ? forceValue : !maintenance.manualEnabled;
      if (next) {
        await setMaintenanceMode(true, maintenance.message || MAINTENANCE_DEFAULT_MESSAGE);
      } else {
        // Ends manual maintenance AND any active/pending scheduled window.
        await endMaintenanceNow();
      }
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
        <header className="topbar">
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
                className={`topbar-key topbar-maint-btn${maintenance.enabled ? " is-on" : ""}${maintenance.hasSchedule && !maintenance.enabled ? " is-scheduled" : ""}`}
                onClick={openMaintenanceModal}
                title={
                  maintenance.enabled
                    ? "Turn maintenance OFF"
                    : maintenance.hasSchedule
                      ? "Maintenance is scheduled"
                      : "Schedule maintenance"
                }
              >
                <IconShield size={15} />
                <span>
                  {maintenance.enabled
                    ? "Maintenance OFF"
                    : maintenance.hasSchedule
                      ? "Scheduled"
                      : "Maintenance"}
                </span>
                <span className="topbar-maint-led" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
        {maintenance.enabled && (
          <div className="connection-banner error" role="status">
            <div>
              <strong>Maintenance mode is ON</strong>
              <span>
                {" "}
                {maintenance.scheduleActive && !maintenance.manualEnabled
                  ? "Scheduled maintenance is active. Borrower apps are blocked and tower alerts are suppressed."
                  : "Borrower apps are blocked and tower alerts are suppressed while items are added or replaced."}
              </span>
            </div>
          </div>
        )}
        {maintenance.hasSchedule && (
          <div className="connection-banner syncing" role="status">
            <div>
              <strong>
                {maintenance.scheduleActive
                  ? "Scheduled maintenance is active"
                  : "Maintenance scheduled"}
              </strong>
              <span>
                {" "}
                {new Date(maintenance.scheduledStartAt).toLocaleString()}
                {maintenance.scheduledEndAt
                  ? ` - ${new Date(maintenance.scheduledEndAt).toLocaleString()}`
                  : " (until ended by an administrator)"}
                {maintenance.announcement ? ` - "${maintenance.announcement}"` : ""}
              </span>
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
          {location.pathname === base && SUBTITLES[base] && (
            <div className="page-head">
              <div>
                <h1>{title}</h1>
                <p className="sub">{SUBTITLES[base]}</p>
              </div>
            </div>
          )}
          <Outlet />
        </main>
      </div>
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
      {maintenanceModal && maintenance.enabled ? (
        <Modal
          title="Maintenance is ON"
          subtitle="Borrower apps are blocked and tower alerts are suppressed."
          onClose={maintenanceBusy ? undefined : () => setMaintenanceModal(false)}
          width={560}
        >
          <div className="card-muted" style={{ marginBottom: 12 }}>
            <strong>
              {maintenance.manualEnabled ? "Manual maintenance is active" : "Scheduled maintenance is active"}
            </strong>
            <div className="meta" style={{ marginTop: 4 }}>
              Disabling maintenance now ends it immediately (and clears any schedule). SmartDock returns to normal within about 10 seconds.
            </div>
          </div>
          {maintenance.hasSchedule && (
            <div className="card-muted" style={{ marginBottom: 12 }}>
              <strong>Scheduled window</strong>
              <div className="meta" style={{ marginTop: 4 }}>
                {new Date(maintenance.scheduledStartAt).toLocaleString()}
                {maintenance.scheduledEndAt
                  ? ` - ${new Date(maintenance.scheduledEndAt).toLocaleString()} (turns off automatically at the end time)`
                  : " (no end time - stays on until disabled)"}
              </div>
              {maintenance.announcement && (
                <div className="meta" style={{ marginTop: 4 }}>Announcement: {maintenance.announcement}</div>
              )}
            </div>
          )}
          <div className="modal-actions eq-modal-footer">
            <button
              type="button"
              className="btn btn-primary"
              disabled={maintenanceBusy}
              onClick={() => applyMaintenance(false)}
            >
              {maintenanceBusy ? "Disabling..." : "Disable maintenance now"}
            </button>
          </div>
        </Modal>
      ) : maintenanceModal && (
        <Modal
          title="Maintenance"
          subtitle="Schedule a maintenance window. Borrowers are notified in advance and maintenance activates automatically at the scheduled time."
          onClose={maintenanceBusy ? undefined : () => setMaintenanceModal(false)}
          width={620}
        >
          {maintenance.hasSchedule && (
            <div className="card-muted" style={{ marginBottom: 12 }}>
              <strong>Upcoming schedule</strong>
              <div className="meta" style={{ marginTop: 4 }}>
                {new Date(maintenance.scheduledStartAt).toLocaleString()}
                {maintenance.scheduledEndAt
                  ? ` - ${new Date(maintenance.scheduledEndAt).toLocaleString()}`
                  : " (until ended by an administrator)"}
              </div>
              {maintenance.announcement && (
                <div className="meta" style={{ marginTop: 4 }}>Announcement: {maintenance.announcement}</div>
              )}
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={maintenanceBusy}
                  onClick={cancelSchedule}
                >
                  Cancel schedule
                </button>
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="maint-start">Maintenance start</label>
            <input
              id="maint-start"
              type="datetime-local"
              className="input"
              value={maintStart}
              onChange={(e) => setMaintStart(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="maint-end">Maintenance end (optional)</label>
            <input
              id="maint-end"
              type="datetime-local"
              className="input"
              value={maintEnd}
              onChange={(e) => setMaintEnd(e.target.value)}
            />
            <span className="field-hint">
              Leave blank to keep maintenance active until an administrator ends it manually.
            </span>
          </div>
          <div className="field">
            <label htmlFor="maint-msg">Announcement to borrowers (optional)</label>
            <textarea
              id="maint-msg"
              className="textarea"
              rows={3}
              maxLength={500}
              value={maintMsg}
              onChange={(e) => setMaintMsg(e.target.value)}
              placeholder="Leave blank to use the automatic announcement: scheduled maintenance day/time and a warning not to use SmartDock."
            />
            <span className="field-hint">
              Sent as a notification to all borrowers with notifications enabled. They will also see the
              announcement in the app, and the full-screen maintenance page appears automatically when the
              window starts.
            </span>
          </div>
          <div className="modal-actions eq-modal-footer">
            <button
              type="button"
              className="btn btn-outline"
              disabled={maintenanceBusy}
              onClick={() => applyMaintenance(true)}
            >
              Enable now (emergency)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={maintenanceBusy}
              onClick={submitSchedule}
            >
              {maintenanceBusy ? "Saving..." : "Schedule & announce"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
