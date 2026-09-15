import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAlertCount, useEquipment, useTransactions } from "../../hooks/useData";
import {
  IconAlert,
  IconBox,
  IconDashboard,
  IconHistory,
  IconLogout,
  IconMenu,
  IconPeople,
} from "../ui/Icons";

const NAV = [
  { to: "/", label: "Dashboard", icon: IconDashboard, end: true },
  { to: "/equipment", label: "Equipment", icon: IconBox },
  { to: "/borrowers", label: "Borrowers", icon: IconPeople },
  { to: "/history", label: "History", icon: IconHistory },
  { to: "/alerts", label: "Alerts", icon: IconAlert },
];

const TITLES = {
  "/": "Dashboard",
  "/equipment": "Equipment",
  "/borrowers": "Borrowers",
  "/history": "Borrowing history",
  "/alerts": "Alerts",
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { stats, now } = useEquipment();
  const { docs: transactions } = useTransactions(200);
  const alertCount = useAlertCount(stats, transactions, now);

  const base = "/" + (location.pathname.split("/")[1] || "");
  const title = TITLES[base] || "SmartDock";
  const email = user?.email || "";

  return (
    <div className="shell">
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="brand">
          <img src="/logo.jpg" alt="SmartDock" />
          <div>
            <div className="name">SmartDock</div>
            <div className="role">Administrator</div>
          </div>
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
              {label}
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
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
