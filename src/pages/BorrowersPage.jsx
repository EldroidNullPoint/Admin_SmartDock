import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useEquipment, useRfidLossReports, useTransactions, useUsers } from "../hooks/useData";
import { disableRfid, resolveLostReport } from "../services/adminService";
import { useToast } from "../context/ToastContext";
import { usePagination } from "../hooks/usePagination";
import { formatDate, fullName, initials } from "../utils/loan";
import { useLoanHelpers } from "../hooks/policyContext";
import BorrowerDrawer from "../components/borrowers/BorrowerDrawer";
import ExtensionRequestsPage from "./ExtensionRequestsPage";
import OverduePage from "./OverduePage";
import RegistrationsPage from "./RegistrationsPage";
import { EmptyState, ErrorCard, PageLoading, Pagination } from "../components/ui";
import { IconPeople, IconSearch } from "../components/ui/Icons";

const FILTERS = [
  ["all", "All"],
  ["holding", "Holding items"],
  ["overdue", "Overdue"],
  ["flagged", "Flagged"],
  ["no_card", "No RFID card"],
  ["pending", "Pending review"],
  ["suspended", "Suspended"],
];

export default function BorrowersPage({ initialTab = "borrowers" }) {
  const { uid } = useParams();
  const navigate = useNavigate();
  const { docs: users, loading, error } = useUsers();
  const { docs: equipment, now } = useEquipment();
  const { docs: transactions } = useTransactions();
  const { docs: lossReports } = useRfidLossReports();
  const toast = useToast();
  const pendingLossReports = useMemo(
    () => lossReports.filter((r) => r.status === "PENDING"),
    [lossReports],
  );
  const [lossBusy, setLossBusy] = useState("");
  const confirmLostCard = async (report) => {
    setLossBusy(report.id);
    try {
      await disableRfid(report.uid, "Lost card confirmed by administrator after borrower report", "LOST");
      await resolveLostReport(report, "DISABLED", "Card disabled by administrator after identity verification. Assign a replacement card to the borrower.");
      toast.success("Lost card disabled. Open the borrower to assign a replacement card.");
    } catch (err) {
      toast.error(err?.message || "Could not disable the lost card.");
    } finally {
      setLossBusy("");
    }
  };
  const rejectLostReport = async (report) => {
    setLossBusy(report.id);
    try {
      await resolveLostReport(report, "REJECTED", "Report rejected after administrator review.");
      toast.success("Lost RFID report rejected.");
    } catch (err) {
      toast.error(err?.message || "Could not update the report.");
    } finally {
      setLossBusy("");
    }
  };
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
  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(rows, 10);

  const selected = uid ? users.find((u) => u.uid === uid) : null;

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      {initialTab === "registrations" ? (
        <RegistrationsPage />
      ) : initialTab === "extensions" ? (
        <ExtensionRequestsPage />
      ) : initialTab === "overdue" ? (
        <OverduePage />
      ) : (
        <>
          {pendingLossReports.length > 0 && (
            <div className="card-muted mt-16" style={{ marginBottom: 16 }}>
              <div className="section-title">Lost RFID card reports ({pendingLossReports.length})</div>
              <p className="meta" style={{ marginBottom: 8 }}>
                Borrowers reported these cards lost. Verify identity, then disable the lost card and assign a replacement from the borrower drawer.
              </p>
              {pendingLossReports.map((report) => {
                const user = users.find((u) => u.uid === report.uid);
                return (
                  <div key={report.id} className="inline" style={{ justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid var(--border, #e3e8e5)" }}>
                    <div>
                      <strong>{report.userName || user?.email || report.uid}</strong>
                      <span className="meta"> · {report.email} · card <span className="mono">{report.cardUidMasked || "****"}</span> · reported {new Date(report.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-amber btn-sm"
                        disabled={lossBusy === report.id}
                        onClick={() => confirmLostCard(report)}
                      >
                        Confirm lost &amp; disable card
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={lossBusy === report.id}
                        onClick={() => rejectLostReport(report)}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="eq-console">
        <div className="eq-console-bar">
          <div className="input-wrap search">
            <input className="input" placeholder="Search name, e-mail or RFID UID…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <span className="eye" style={{ pointerEvents: "none" }}>
              <IconSearch />
            </span>
          </div>
          <select className="select" aria-label="Filter borrowers" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {FILTERS.map(([k, label]) => (
              <option key={k} value={k}>
                {k === "all" ? "All borrowers" : label}
              </option>
            ))}
          </select>
        </div>

        {rows.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState icon={<IconPeople size={24} />} title={users.length === 0 ? "No borrowers yet" : "No borrowers match"} hint={users.length === 0 ? "Accounts appear here as soon as someone signs up in the SmartDock app." : "Try a different search or filter."} />
          </div>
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
                {pageItems.map((u) => {
                  const h = holdingByUid.get(u.uid) || { count: 0, overdue: 0 };
                  const isAlert = h.overdue > 0 || u.flagged || u.accountStatus === "SUSPENDED" || u.accountStatus === "REJECTED";
                  const statusLabel =
                    u.accountStatus === "REGISTERED_PENDING_VERIFICATION"
                      ? "PENDING REVIEW"
                      : u.accountStatus.replaceAll("_", " ");
                  return (
                    <tr
                      key={u.uid}
                      className={`clickable${isAlert ? " eq-row-overdue" : ""}`}
                      onClick={() => navigate(`/borrowers/${u.uid}`)}
                    >
                      <td>
                        <div className="cell-main">
                          <div className="avatar">{initials(u)}</div>
                          <div>
                            <div className="title">{fullName(u)}</div>
                            <div className="meta">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {u.rfidCardUid ? (
                          <span className="box-bay-tag mono">{u.rfidCardUid}</span>
                        ) : (
                          <span className="pill pill-due-soon">No card</span>
                        )}
                      </td>
                      <td>
                        {h.count === 0 ? (
                          <span className="muted">—</span>
                        ) : (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span>
                              {h.count} item{h.count > 1 ? "s" : ""}
                            </span>
                            {h.overdue > 0 && (
                              <span className="box-due-badge is-overdue mono">{h.overdue} overdue</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`pill ${u.accountStatus === "REGISTERED_PENDING_VERIFICATION" ? "pill-due-soon" : u.accountStatus === "REJECTED" || u.accountStatus === "SUSPENDED" ? "pill-overdue" : "pill-available"}`}>
                          {statusLabel}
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
            <Pagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
          </div>
        )}
      </div>

      {selected && <BorrowerDrawer user={selected} equipment={equipment} transactions={transactions} now={now} onClose={() => navigate("/borrowers")} />}
      {uid && !selected && !loading && <EmptyState title="Borrower not found" hint="That account may have been removed." />}
        </>
      )}
    </>
  );
}
