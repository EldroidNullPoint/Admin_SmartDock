import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useExtensionRequests, useUsers } from "../hooks/useData";
import { decideExtension } from "../services/adminService";
import { friendlyError } from "../services/errors";
import { formatDateTime, fullName, STATUS_BORROWED } from "../utils/loan";
import { EmptyState, ErrorCard, Modal, PageLoading, Spinner } from "../components/ui";
import { IconClock } from "../components/ui/Icons";
import { useToast } from "../context/ToastContext";

export default function ExtensionRequestsPage() {
  const toast = useToast();
  const { docs: requests, loading, error } = useExtensionRequests();
  const { docs: users } = useUsers();
  const { docs: equipment } = useEquipment();
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const usersById = useMemo(() => new Map(users.map((user) => [user.uid, user])), [users]);
  const equipmentById = useMemo(() => new Map(equipment.map((item) => [item.id, item])), [equipment]);
  const pending = requests.filter((request) => request.decision === "PENDING");
  const reviewed = requests.filter((request) => request.decision !== "PENDING");

  const submitDecision = async (decision) => {
    const value = reason.trim();
    if (value.length < 5) {
      setReasonError("Enter a decision reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    try {
      await decideExtension(selected.id, decision, value);
      toast.success(`Extension ${decision.toLowerCase()} decision recorded.`);
      setSelected(null);
      setReason("");
      setReasonError("");
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Extension requests</h1>
          <p className="sub">{pending.length} pending · {reviewed.length} reviewed</p>
        </div>
      </div>
      <div className="card-muted mb-16">
        Admin decisions are recorded for backend processing. This web client does not change a loan's authoritative due time.
      </div>
      {pending.length === 0 ? (
        <EmptyState icon={<IconClock size={24} />} title="No pending extension requests" hint="Borrower-submitted requests will appear here when the backend contract is connected." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Borrower</th><th>Equipment</th><th>Current due</th><th>Requested</th><th>Reason</th><th>Requested at</th><th /></tr>
            </thead>
            <tbody>
              {pending.map((request) => {
                const borrower = usersById.get(request.borrowerUid);
                const item = equipmentById.get(request.equipmentId)
                  || equipment.find((candidate) => candidate.borrowedBy === request.borrowerUid && candidate.status === STATUS_BORROWED);
                return (
                  <tr key={request.id}>
                    <td>{borrower ? <Link to={`/borrowers/${borrower.uid}`}>{fullName(borrower)}</Link> : request.borrowerUid}</td>
                    <td>{item ? `Box ${item.boxNumber} · ${item.name}` : request.equipmentId}</td>
                    <td>{formatDateTime(request.currentDueAt || item?.dueAt)}</td>
                    <td>+{request.requestedDurationMinutes} min</td>
                    <td>{request.reason || "—"}</td>
                    <td className="muted">{formatDateTime(request.requestedAt)}</td>
                    <td><button className="btn btn-outline btn-sm" onClick={() => { setSelected(request); setReason(""); setReasonError(""); }}>Review</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {reviewed.length > 0 && (
        <section className="mt-24">
          <div className="card-header"><div><div className="section-title">Reviewed requests</div></div></div>
          {reviewed.map((request) => (
            <div className="row-card" key={request.id}>
              <div className="grow">
                <div className="title">{request.decision} · {equipmentById.get(request.equipmentId)?.name || request.equipmentId}</div>
                <div className="meta">{usersById.get(request.borrowerUid) ? fullName(usersById.get(request.borrowerUid)) : request.borrowerUid} · {formatDateTime(request.reviewedAt || request.requestedAt)}</div>
                {request.decisionReason && <div className="body">{request.decisionReason}</div>}
              </div>
              <span className={`pill ${request.decision === "APPROVED" ? "pill-available" : "pill-overdue"}`}>{request.decision}</span>
            </div>
          ))}
        </section>
      )}
      {selected && (
        <Modal title="Review extension request" subtitle={`${selected.requestedDurationMinutes} additional minutes requested`} onClose={busy ? undefined : () => setSelected(null)}>
          <p>{selected.reason}</p>
          <div className="meta mt-8">Current due time remains {formatDateTime(selected.currentDueAt || equipmentById.get(selected.equipmentId)?.dueAt || equipment.find((item) => item.borrowedBy === selected.borrowerUid && item.status === STATUS_BORROWED)?.dueAt)} until backend validation applies an approved decision.</div>
          <div className="field mt-16">
            <label htmlFor="extension-decision-reason">Decision reason</label>
            <textarea id="extension-decision-reason" className={`textarea${reasonError ? " invalid" : ""}`} value={reason} onChange={(event) => { setReason(event.target.value); setReasonError(""); }} maxLength={500} autoFocus />
            {reasonError && <span className="field-error">{reasonError}</span>}
          </div>
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={() => setSelected(null)} disabled={busy}>Cancel</button>
            <button className="btn btn-danger" onClick={() => submitDecision("REJECTED")} disabled={busy}>{busy ? <Spinner sm /> : "Reject"}</button>
            <button className="btn btn-primary" onClick={() => submitDecision("APPROVED")} disabled={busy}>{busy ? <Spinner sm light /> : "Approve"}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
