import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEquipment, useTransactions, useUsers } from "../hooks/useData";
import { formatDate, fullName, initials } from "../utils/loan";
import { useLoanHelpers } from "../hooks/policyContext";
import BorrowerDrawer from "../components/borrowers/BorrowerDrawer";
import { EmptyState, ErrorCard, PageLoading } from "../components/ui";
import { IconClock, IconPeople, IconSearch } from "../components/ui/Icons";

const FILTERS = [
  ["all", "All"],
  ["holding", "Holding items"],
  ["overdue", "Overdue"],
  ["flagged", "Flagged"],
  ["no_card", "No RFID card"],
  ["pending", "Pending review"],
  ["suspended", "Suspended"],
];

export default function BorrowersPage() {
  const { uid } = useParams();
  const navigate = useNavigate();
  const { docs: users, loading, error } = useUsers();
  const { docs: equipment, now } = useEquipment();
  const { docs: transactions } = useTransactions();
  const { isOverdue } = useLoanHelpers();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const holdingByUid = useMemo(() => {
    const m = new Map();
    equipment.forEach((e) => {
      if (!e.borrowedBy) return;
      const cur = m.get(e.borrowedBy) || { count: 0, overdue: 0 };
      cur.count += 1;
      if (isOverdue(e, now)) cur.overdue += 1;
      m.set(e.borrowedBy, cur);
    });
    return m;
  }, [equipment, now, isOverdue]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const h = holdingByUid.get(u.uid) || { count: 0, overdue: 0 };
      if (q && !`${u.firstName} ${u.lastName} ${u.email} ${u.rfidCardUid}`.toLowerCase().includes(q)) return false;
      switch (filter) {
        case "holding":
          return h.count > 0;
        case "overdue":
          return h.overdue > 0;
        case "flagged":
          return u.flagged;
        case "no_card":
          return !u.rfidCardUid;
        case "pending":
          return u.accountStatus === "REGISTERED_PENDING_VERIFICATION";
        case "suspended":
          return u.accountStatus === "SUSPENDED";
        default:
          return true;
      }
    });
  }, [users, holdingByUid, search, filter]);

  const selected = uid ? users.find((u) => u.uid === uid) : null;

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Borrowers</h1>
          <p className="sub">
            {users.length} accounts · {users.filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION").length} pending review · {users.filter((u) => u.rfidCardUid && u.rfidStatus === "ACTIVE").length} active RFID cards
          </p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/extension-requests">
            <IconClock size={18} />
            Extension requests
          </Link>
        </div>
      </div>

      <div className="toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search name, e-mail or RFID UID…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <div className="chip-row">
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${filter === k ? " active" : ""}`} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<IconPeople size={24} />} title={users.length === 0 ? "No borrowers yet" : "No borrowers match"} hint={users.length === 0 ? "Accounts appear here as soon as someone signs up in the SmartDock app." : "Try a different search or filter."} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Borrower</th>
                <th>RFID card</th>
                <th>Holding</th>
                <th>Account</th>
                <th>Sign-in</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const h = holdingByUid.get(u.uid) || { count: 0, overdue: 0 };
                return (
                  <tr key={u.uid} className="clickable" onClick={() => navigate(`/borrowers/${u.uid}`)}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar">{initials(u)}</div>
                        <div>
                          <div className="title">{fullName(u)}</div>
                          <div className="meta">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{u.rfidCardUid ? <span className="mono">{u.rfidCardUid}</span> : <span className="pill pill-due-soon">No card</span>}</td>
                    <td>
                      {h.count === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        <span>
                          {h.count} item{h.count > 1 ? "s" : ""}
                          {h.overdue > 0 && <span className="danger-text bold"> · {h.overdue} overdue</span>}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`pill ${u.accountStatus === "REGISTERED_PENDING_VERIFICATION" ? "pill-due-soon" : u.accountStatus === "REJECTED" || u.accountStatus === "SUSPENDED" ? "pill-overdue" : "pill-available"}`}>
                        {u.accountStatus.replaceAll("_", " ")}
                      </span>
                      {u.flagged && <span className="pill pill-overdue" style={{ marginLeft: 6 }}>Flagged</span>}
                    </td>
                    <td className="muted">{u.provider === "google.com" ? "Google" : "E-mail"}</td>
                    <td className="muted">{formatDate(u.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && <BorrowerDrawer user={selected} equipment={equipment} transactions={transactions} now={now} onClose={() => navigate("/borrowers")} />}
      {uid && !selected && !loading && <EmptyState title="Borrower not found" hint="That account may have been removed." />}
    </>
  );
}
