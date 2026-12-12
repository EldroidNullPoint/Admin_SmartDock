import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications, useUsers } from "../hooks/useData";
import { formatDateTime } from "../utils/loan";
import { EmptyState, ErrorCard, PageLoading, TypePill } from "../components/ui";
import { IconBell, IconSearch, IconSettings } from "../components/ui/Icons";

export default function NotificationsPage() {
  const { docs: notifications, loading, error } = useNotifications();
  const { docs: users } = useUsers();
  const [readFilter, setReadFilter] = useState("all");
  const [type, setType] = useState("all");
  const [search, setSearch] = useState("");

  const usersById = useMemo(() => new Map(users.map((user) => [user.uid, user])), [users]);
  const types = useMemo(
    () => [...new Set(notifications.map((notification) => notification.type).filter(Boolean))].sort(),
    [notifications],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((notification) => {
      if (readFilter === "unread" && notification.read) return false;
      if (readFilter === "read" && !notification.read) return false;
      if (type !== "all" && notification.type !== type) return false;
      if (q) {
        const haystack = `${notification.title} ${notification.body} ${notification.equipmentName} ${notification.uid}`;
        if (!haystack.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [notifications, readFilter, type, search]);

  const unread = notifications.filter((notification) => !notification.read).length;

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Notifications</h1>
          <p className="sub">{notifications.length} total · {unread} unread · delivered to borrower inboxes</p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/notification-settings">
            <IconSettings size={18} />
            Notification settings
          </Link>
        </div>
      </div>

      <div className="card-muted mb-16">
        Notifications are written by the dashboard, the borrower app and the backend. Read state is owned by the recipient;
        administrators can inspect and filter the inbox but cannot mark a borrower&apos;s notification as read.
      </div>

      <div className="toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search title, body or equipment…" value={search} onChange={(event) => setSearch(event.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <select className="select" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="all">All types</option>
          {types.map((value) => (
            <option key={value} value={value}>{value.replaceAll("_", " ")}</option>
          ))}
        </select>
        <div className="chip-row">
          {[["all", "All"], ["unread", "Unread"], ["read", "Read"]].map(([value, label]) => (
            <button key={value} className={`chip${readFilter === value ? " active" : ""}`} onClick={() => setReadFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<IconBell size={24} />}
          title={notifications.length === 0 ? "No notifications yet" : "No notifications match these filters"}
          hint={notifications.length === 0 ? "Borrow, return, due-date and overdue messages will appear here as they are created." : "Try a different type, read state or search."}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Recipient</th>
                <th>Notification</th>
                <th>Type</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((notification) => {
                const user = usersById.get(notification.uid);
                return (
                  <tr key={notification.id} className={notification.read ? "muted-row" : ""}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(notification.createdAt)}</td>
                    <td>
                      {notification.uid ? (
                        <Link to={`/borrowers/${notification.uid}`}>
                          {user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email : notification.uid}
                        </Link>
                      ) : <span className="muted">System</span>}
                    </td>
                    <td>
                      <div className="title">{notification.title || "Untitled"}</div>
                      <div className="meta">{notification.body}</div>
                      {notification.equipmentName ? <div className="meta">{notification.equipmentName}{notification.boxNumber ? ` · Box ${notification.boxNumber}` : ""}</div> : null}
                    </td>
                    <td><TypePill type={notification.type} /></td>
                    <td>
                      <span className={`pill ${notification.read ? "pill-outline" : "pill-due-soon"}`}>
                        {notification.read ? "Read" : "Unread"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
