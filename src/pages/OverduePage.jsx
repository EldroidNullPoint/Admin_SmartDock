import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useNotifications, useTransactions, useUsers } from "../hooks/useData";
import { useToast } from "../context/ToastContext";
import { escalateOverdue, sendOverdueReminder } from "../services/alertService";
import { forceReturn } from "../services/equipmentService";
import ManualReturnModal from "../components/equipment/ManualReturnModal";
import { friendlyError } from "../services/errors";
import { duration, formatDateTime, fullName, notificationId, NOTIF_OVERDUE, TXN_OVERDUE } from "../utils/loan";
import { useLoanHelpers } from "../hooks/policyContext";
import { ConfirmDialog, EmptyState, EquipmentThumb, ErrorCard, PageLoading, Spinner } from "../components/ui";
import { IconAlert, IconBell, IconCheck, IconFlag, IconUndo } from "../components/ui/Icons";

export default function OverduePage() {
  const toast = useToast();
  const { stats, now, loading, error } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: transactions } = useTransactions(0);
  const { docs: notifications } = useNotifications();
  const { isEscalated, dueLabel, graceMs } = useLoanHelpers();
  const [modal, setModal] = useState(null); // {kind:'return'|'escalate', item}
  const [busyId, setBusyId] = useState(null);

  const usersById = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const remindedIds = useMemo(() => new Set(notifications.map((n) => n.id)), [notifications]);
  const overdueLog = useMemo(() => transactions.filter((t) => t.type === TXN_OVERDUE), [transactions]);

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
      <div className="page-head">
        <div>
          <h1>Overdue loans</h1>
          <p className="sub">
            {stats.overdue} overdue loan{stats.overdue === 1 ? "" : "s"} · {stats.escalated} past the {duration(graceMs)} grace period
          </p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/incidents">
            <IconAlert size={18} />
            Security incidents
          </Link>
        </div>
      </div>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Loan deadline actions</div>
            <div className="section-sub">FR-06 / FR-07 — remind the borrower, escalate, or mark the item returned</div>
          </div>
        </div>
        {stats.overdueItems.length === 0 ? (
          <div className="card-success inline">
            <IconCheck size={18} /> Every borrowed item is still within its loan window.
          </div>
        ) : (
          stats.overdueItems.map((e) => {
            const escalated = isEscalated(e, now);
            const user = usersById.get(e.borrowedBy);
            const reminded = remindedIds.has(notificationId(e.borrowedBy, e.id, e.borrowedAt, NOTIF_OVERDUE));
            const busy = busyId === e.id;
            return (
              <div key={e.id} className="card mb-16" style={{ borderColor: escalated ? "var(--error-red)" : undefined }}>
                <div className="row-card" style={{ border: 0, padding: 0, marginBottom: 12 }}>
                  <EquipmentThumb equipment={e} />
                  <div className="grow">
                    <div className="inline">
                      <span className="title">{e.name}</span>
                      <span className="pill pill-overdue">{dueLabel(e.dueAt, now)}</span>
                      {escalated && <span className="pill pill-dark">Escalated</span>}
                      {user?.flagged && <span className="pill pill-overdue">Borrower flagged</span>}
                      {reminded && <span className="pill pill-due-soon">Reminded</span>}
                    </div>
                    <div className="meta">
                      Box {e.boxNumber} · borrowed {formatDateTime(e.borrowedAt)} · due {formatDateTime(e.dueAt)}
                    </div>
                    <div className="meta">
                      Held by{" "}
                      {user ? (
                        <Link to={`/borrowers/${user.uid}`}>{fullName(user)}</Link>
                      ) : (
                        <strong>{e.borrowedByName || "Unknown borrower"}</strong>
                      )}
                      {user?.email ? ` · ${user.email}` : ""}
                      {user?.rfidCardUid ? ` · RFID ${user.rfidCardUid}` : ""}
                    </div>
                  </div>
                </div>
                <div className="inline">
                  <button className="btn btn-outline btn-sm" disabled={busy || reminded} onClick={() => run(e.id, () => sendOverdueReminder(e), "Overdue reminder sent to the borrower's inbox.")}>
                    {busy ? <Spinner sm /> : <IconBell size={16} />}
                    {reminded ? "Reminder sent" : "Send reminder"}
                  </button>
                  <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => setModal({ kind: "escalate", item: e })}>
                    <IconFlag size={16} />
                    Escalate & flag
                  </button>
                  <button className="btn btn-amber btn-sm" disabled={busy} onClick={() => setModal({ kind: "return", item: e })}>
                    <IconUndo size={16} />
                    Mark returned
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Escalation log</div>
            <div className="section-sub">Overdue events recorded against borrower accounts</div>
          </div>
        </div>
        {overdueLog.length === 0 ? (
          <div className="card-muted">No overdue escalations recorded.</div>
        ) : (
          overdueLog.map((t) => (
            <div key={t.id} className="row-card">
              <div className="icon-circle amber">
                <IconFlag size={20} />
              </div>
              <div className="grow">
                <div className="title">
                  {t.userName || t.uid} · {t.equipmentName || t.equipmentId}
                </div>
                <div className="meta">
                  Box {t.boxNumber} · {formatDateTime(t.timestamp)}
                </div>
              </div>
            </div>
          ))
        )}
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
          message={`Flags ${modal.item.borrowedByName || "the borrower"}'s account, records an "overdue" event in the history and sends an overdue reminder if none was sent yet. The flag can be removed later from the borrower's profile.`}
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
