import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useNotifications, useTransactions, useUsers } from "../hooks/useData";
import { useToast } from "../context/ToastContext";
import { escalateOverdue, logAlert, sendOverdueReminder } from "../services/alertService";
import { forceReturn } from "../services/equipmentService";
import { friendlyError } from "../services/errors";
import { dueLabel, formatDateTime, fullName, isEscalated, notificationId, NOTIF_OVERDUE, TXN_ALERT, TXN_OVERDUE, GRACE_PERIOD_MS, duration } from "../utils/loan";
import { ConfirmDialog, EmptyState, EquipmentThumb, ErrorCard, Modal, PageLoading, Spinner } from "../components/ui";
import { IconAlert, IconBell, IconCheck, IconFlag, IconPlus, IconUndo } from "../components/ui/Icons";

export default function AlertsPage() {
  const toast = useToast();
  const { docs: equipment, stats, now, loading, error } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: transactions } = useTransactions(500);
  const { docs: notifications } = useNotifications();
  const [modal, setModal] = useState(null); // {kind:'return'|'escalate'|'log', item?}
  const [busyId, setBusyId] = useState(null);

  const usersById = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const remindedIds = useMemo(() => new Set(notifications.map((n) => n.id)), [notifications]);
  const alerts = useMemo(() => transactions.filter((t) => t.type === TXN_ALERT), [transactions]);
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
          <h1>Alerts</h1>
          <p className="sub">
            {stats.overdue} overdue loan{stats.overdue === 1 ? "" : "s"} · {stats.escalated} past the {duration(GRACE_PERIOD_MS)} grace period · {alerts.length} unauthorized-removal alert{alerts.length === 1 ? "" : "s"} logged
          </p>
        </div>
        <div className="actions">
          <button className="btn btn-outline" onClick={() => setModal({ kind: "log" })}>
            <IconPlus size={18} />
            Log an alert
          </button>
        </div>
      </div>

      <section>
        <div className="card-header">
          <div>
            <div className="section-title">Overdue loans</div>
            <div className="section-sub">FR-06 / FR-07 — remind the borrower, escalate, or mark the item returned</div>
          </div>
        </div>
        {stats.overdueItems.length === 0 ? (
          <div className="card-success inline">
            <IconCheck size={18} /> Every borrowed item is still within its 24-hour loan.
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

      <div className="grid-2 mt-24">
        <section>
          <div className="card-header">
            <div>
              <div className="section-title">Unauthorized removals</div>
              <div className="section-sub">FR-04 — items taken without a valid RFID session</div>
            </div>
          </div>
          {alerts.length === 0 ? (
            <div className="card-muted">No unauthorized-removal alerts have been logged. The tower will write these automatically; staff can log one manually with "Log an alert".</div>
          ) : (
            alerts.map((t) => (
              <div key={t.id} className="row-card">
                <div className="icon-circle overdue">
                  <IconAlert size={20} />
                </div>
                <div className="grow">
                  <div className="title">
                    {t.equipmentName || t.equipmentId} · Box {t.boxNumber}
                  </div>
                  <div className="meta">
                    {formatDateTime(t.timestamp)} · {t.uid ? <Link to={`/borrowers/${t.uid}`}>{t.userName || t.uid}</Link> : "no active session"}
                  </div>
                  {t.note && <div className="body">{t.note}</div>}
                </div>
              </div>
            ))
          )}
        </section>

        <section>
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
      </div>

      {modal?.kind === "return" && (
        <ConfirmDialog
          title={`Mark ${modal.item.name} as returned?`}
          message={`Clears the overdue loan held by ${modal.item.borrowedByName || "the borrower"}, logs a return and notifies them. Only do this once the item is physically back in Box ${modal.item.boxNumber}.`}
          confirmLabel="Mark returned"
          busy={busyId === modal.item.id}
          onClose={() => setModal(null)}
          onConfirm={() => run(modal.item.id, () => forceReturn(modal.item.id), `${modal.item.name} is available again.`)}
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
      {modal?.kind === "log" && (
        <LogAlertModal equipment={equipment} users={users} busy={busyId === "log"} onClose={() => setModal(null)} onSubmit={(data) => run("log", () => logAlert(data), "Alert logged.")} />
      )}
    </>
  );
}

function LogAlertModal({ equipment, users, busy, onClose, onSubmit }) {
  const [equipmentId, setEquipmentId] = useState(equipment[0]?.id || "");
  const [uid, setUid] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const eq = equipment.find((x) => x.id === equipmentId);
    if (!eq) return setError("Choose the box the item was taken from.");
    onSubmit({ equipment: eq, user: users.find((u) => u.uid === uid) || null, note });
  };

  return (
    <Modal title="Log an unauthorized removal" subtitle="Writes an 'alert' transaction — the same record the tower produces when its sensor trips outside a session." onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label>Box</label>
          <select className="select" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
            {equipment.map((e) => (
              <option key={e.id} value={e.id}>
                Box {e.boxNumber} · {e.name}
              </option>
            ))}
          </select>
          {error && <span className="field-error">{error}</span>}
        </div>
        <div className="field">
          <label>Borrower (if identified)</label>
          <select className="select" value={uid} onChange={(e) => setUid(e.target.value)}>
            <option value="">Unknown / no active session</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                {fullName(u)} — {u.email}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Note</label>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened? e.g. Buzzer triggered at 14:05, item missing from box." />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || equipment.length === 0}>
            {busy ? <Spinner sm light /> : "Log alert"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
