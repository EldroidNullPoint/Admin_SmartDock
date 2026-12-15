import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useNotifications, useTransactions, useUsers } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { useToast } from "../context/ToastContext";
import { escalateOverdue, sendOverdueReminder } from "../services/alertService";
import { forceReturn } from "../services/equipmentService";
import ManualReturnModal from "../components/equipment/ManualReturnModal";
import { friendlyError } from "../services/errors";
import { formatDateTime, fullName, notificationId, NOTIF_OVERDUE, TXN_OVERDUE } from "../utils/loan";
import { useLoanHelpers } from "../hooks/policyContext";
import { ConfirmDialog, EmptyState, EquipmentThumb, ErrorCard, PageLoading, Pagination, Spinner } from "../components/ui";
import { IconBell, IconCheck, IconFlag, IconUndo } from "../components/ui/Icons";

export default function OverduePage() {
  const toast = useToast();
  const { stats, now, loading, error } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: transactions } = useTransactions(0);
  const { docs: notifications } = useNotifications();
  const { isEscalated, dueLabel } = useLoanHelpers();
  const [modal, setModal] = useState(null); // {kind:'return'|'escalate', item}
  const [busyId, setBusyId] = useState(null);

  const usersById = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const remindedIds = useMemo(() => new Set(notifications.map((n) => n.id)), [notifications]);
  const overdueLog = useMemo(() => transactions.filter((t) => t.type === TXN_OVERDUE), [transactions]);
  const queuePg = usePagination(stats.overdueItems, 10);
  const logPg = usePagination(overdueLog, 10);

  const run = async (id, fn, message) => {
    setBusyId(id);
    try {
      const result = await fn();
      if (result === false) toast.info("A reminder for this loan was already sent.");
      else toast.success(message);
      setModal(null);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <section>
        <div className="eq-console">
          <div className="eq-console-bar">
            <div className="surv-health-row">
              <span className="box-bay-code mono">OVERDUE QUEUE</span>
              <span className={`pill ${stats.overdueItems.length > 0 ? "pill-overdue" : "pill-available"}`}>
                {stats.overdueItems.length} overdue
              </span>
              <span className="box-micro mono">Remind, escalate, or mark returned</span>
            </div>
          </div>

          {stats.overdueItems.length === 0 ? (
            <div style={{ padding: 20 }}>
              <div className="card-success inline">
                <IconCheck size={18} /> Every borrowed item is still within its loan window.
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Held by</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queuePg.pageItems.map((e) => {
                    const escalated = isEscalated(e, now);
                    const user = usersById.get(e.borrowedBy);
                    const reminded = remindedIds.has(notificationId(e.borrowedBy, e.id, e.borrowedAt, NOTIF_OVERDUE));
                    const busy = busyId === e.id;
                    const boxLabel = `Box ${String(e.boxNumber || 0).padStart(2, "0")}`;
                    return (
                      <tr key={e.id} className={escalated ? "eq-row-overdue" : undefined}>
                        <td>
                          <div className="cell-main">
                            <EquipmentThumb equipment={e} />
                            <div>
                              <div className="title">{e.name}</div>
                              <div className="meta">
                                {boxLabel} · Borrowed {formatDateTime(e.borrowedAt)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="stack" style={{ gap: 2 }}>
                            {user ? (
                              <Link className="bold" to={`/borrowers/${user.uid}`} style={{ color: "var(--text-primary)" }}>
                                {fullName(user)}
                              </Link>
                            ) : (
                              <span className="bold">{e.borrowedByName || "Unknown borrower"}</span>
                            )}
                            {user?.email && <span className="meta">{user.email}</span>}
                            {user?.rfidCardUid && <span className="meta mono">RFID {user.rfidCardUid}</span>}
                          </div>
                        </td>
                        <td>
                          <div className="stack" style={{ gap: 4 }}>
                            <span className="danger-text bold">{dueLabel(e.dueAt, now)}</span>
                            <span className="meta">Due {formatDateTime(e.dueAt)}</span>
                            {(escalated || user?.flagged || reminded) && (
                              <div className="inline" style={{ gap: 6, marginTop: 2 }}>
                                {escalated && <span className="pill pill-dark">Escalated</span>}
                                {user?.flagged && <span className="pill pill-overdue">Flagged</span>}
                                {reminded && <span className="pill pill-due-soon">Reminded</span>}
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="actions">
                            <button
                              className="btn btn-outline btn-sm"
                              disabled={busy || reminded}
                              onClick={() => run(e.id, () => sendOverdueReminder(e), "Overdue reminder sent to the borrower's inbox.")}
                            >
                              {busy ? <Spinner sm /> : <IconBell size={15} />}
                              {reminded ? "Sent" : "Remind"}
                            </button>
                            <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => setModal({ kind: "escalate", item: e })}>
                              <IconFlag size={15} />
                              Escalate
                            </button>
                            <button className="btn btn-amber btn-sm" disabled={busy} onClick={() => setModal({ kind: "return", item: e })}>
                              <IconUndo size={15} />
                              Mark returned
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pagination
                page={queuePg.page}
                totalItems={queuePg.totalItems}
                pageSize={queuePg.pageSize}
                onPageChange={queuePg.setPage}
              />
            </div>
          )}
        </div>
      </section>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Escalation log</div>
            <div className="section-sub">Overdue events recorded against borrower accounts</div>
          </div>
        </div>
        <div className="eq-console">
          {overdueLog.length === 0 ? (
            <div style={{ padding: 20 }} className="muted">
              No overdue escalations recorded.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Borrower</th>
                    <th>Equipment</th>
                    <th>Box</th>
                  </tr>
                </thead>
                <tbody>
                  {logPg.pageItems.map((t) => (
                    <tr key={t.id}>
                      <td className="muted mono">{formatDateTime(t.timestamp)}</td>
                      <td className="bold">{t.userName || t.uid}</td>
                      <td>{t.equipmentName || t.equipmentId}</td>
                      <td>
                        <span className="box-bay-code mono">BOX {String(t.boxNumber || 0).padStart(2, "0")}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                page={logPg.page}
                totalItems={logPg.totalItems}
                pageSize={logPg.pageSize}
                onPageChange={logPg.setPage}
                onPageSizeChange={logPg.setPageSize}
              />
            </div>
          )}
        </div>
      </section>

      {modal?.kind === "return" && (
        <ManualReturnModal
          item={modal.item}
          busy={busyId === modal.item.id}
          onClose={() => setModal(null)}
          onConfirm={(reason) => run(modal.item.id, () => forceReturn(modal.item.id, reason), `${modal.item.name} is available again.`)}
        />
      )}
      {modal?.kind === "escalate" && (
        <ConfirmDialog
          title={`Escalate ${modal.item.name}?`}
          meta={`BOX ${String(modal.item.boxNumber || 0).padStart(2, "0")} · ${modal.item.borrowedByName || "Unknown borrower"}`}
          message="Flags the borrower's account, logs an overdue event, and sends a reminder."
          confirmLabel="Escalate & flag"
          danger
          busy={busyId === modal.item.id}
          onClose={() => setModal(null)}
          onConfirm={() => run(modal.item.id, () => escalateOverdue(modal.item), "Borrower flagged and overdue event logged.")}
        />
      )}
    </>
  );
}
