import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications, useUsers } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { formatDateTime } from "../utils/loan";
import { EmptyState, ErrorCard, PageLoading, Pagination, TypePill } from "../components/ui";
import { IconBell, IconSearch } from "../components/ui/Icons";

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
  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(rows, 10);

  const unread = notifications.filter((notification) => !notification.read).length;

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="eq-console">
        <div className="eq-console-bar">
          <div className="input-wrap search">
            <input className="input" placeholder="Search title, body or equipment…" value={search} onChange={(event) => setSearch(event.target.value)} />
            <span className="eye" style={{ pointerEvents: "none" }}>
              <IconSearch />
            </span>
          </div>
          <select className="select" aria-label="Filter by notification type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="all">All types</option>
            {types.map((value) => (
              <option key={value} value={value}>{value.replaceAll("_", " ")}</option>
            ))}
          </select>
          <select className="select" aria-label="Filter by read state" value={readFilter} onChange={(event) => setReadFilter(event.target.value)}>
            <option value="all">All states</option>
            <option value="unread">Unread ({unread})</option>
            <option value="read">Read ({notifications.length - unread})</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              icon={<IconBell size={24} />}
              title={notifications.length === 0 ? "No notifications yet" : "No notifications match these filters"}
              hint={notifications.length === 0 ? "Borrow, return, due-date and overdue messages will appear here as they are created." : "Try a different type, read state or search."}
            />
          </div>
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
                {pageItems.map((notification) => {
                  const user = usersById.get(notification.uid);
                  const isAlert = notification.type === "SECURITY_ALERT" && !notification.read;
                  return (
                    <tr
                      key={notification.id}
                      className={`${isAlert ? "eq-row-overdue " : ""}${notification.read ? "muted-row" : ""}`}
                    >
                      <td className="muted mono" style={{ whiteSpace: "nowrap" }}>{formatDateTime(notification.createdAt)}</td>
                      <td>
                        {notification.uid ? (
                          <Link className="bold" to={`/borrowers/${notification.uid}`}>
                            {user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email : notification.uid}
                          </Link>
                        ) : (
                          <span className="muted">System</span>
                        )}
                      </td>
                      <td>
                        <div className="title">{notification.title || "Untitled"}</div>
                        <div className="meta">{notification.body}</div>
                        {notification.equipmentName ? (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                            {notification.boxNumber ? (
                              <span className="box-bay-code mono">BOX {String(notification.boxNumber).padStart(2, "0")}</span>
                            ) : null}
                            <span className="meta">{notification.equipmentName}</span>
                          </div>
                        ) : null}
                      </td>
                      <td><TypePill type={notification.type} /></td>
                      <td>
                        <div className="eq-bay-cell">
                          <span className={`box-led box-led--${notification.read ? "neutral" : isAlert ? "red" : "amber"}`} aria-hidden="true" />
                          <span className={`pill ${notification.read ? "pill-outline" : "pill-due-soon"}`}>
                            {notification.read ? "Read" : "Unread"}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
          </div>
        )}
      </div>
    </>
  );
}
