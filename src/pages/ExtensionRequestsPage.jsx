import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useExtensionRequests, useUsers } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { decideExtension } from "../services/adminService";
import { friendlyError } from "../services/errors";
import { formatDateTime, fullName, STATUS_BORROWED } from "../utils/loan";
import { EmptyState, ErrorCard, Modal, PageLoading, Pagination, Spinner } from "../components/ui";
import { IconClock } from "../components/ui/Icons";
import { useToast } from "../context/ToastContext";

const QUICK_DECISION_REASONS = [
  "Approved — valid schedule",
  "Approved — short grace",
  "Denied — item needed",
  "Denied — policy limit",
];

export default function ExtensionRequestsPage() {
  const toast = useToast();
  const { docs: requests, loading, error } = useExtensionRequests();
  const { docs: users } = useUsers();
  const { docs: equipment } = useEquipment();
  const [tab, setTab] = useState("pending"); // "pending" | "reviewed" | "all"
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const usersById = useMemo(() => new Map(users.map((user) => [user.uid, user])), [users]);
  const equipmentById = useMemo(() => new Map(equipment.map((item) => [item.id, item])), [equipment]);
  const pending = requests.filter((request) => request.decision === "PENDING");
  const reviewed = requests.filter((request) => request.decision !== "PENDING");

  const visibleRows = tab === "pending" ? pending : tab === "reviewed" ? reviewed : requests;
  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(visibleRows, 10);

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

  const selectedBorrower = selected ? usersById.get(selected.borrowerUid) : null;
  const selectedItem = selected
    ? equipmentById.get(selected.equipmentId) ||
      equipment.find((candidate) => candidate.borrowedBy === selected.borrowerUid && candidate.status === STATUS_BORROWED)
    : null;
  const selectedDueAt = selected ? selected.currentDueAt || selectedItem?.dueAt : null;

  return (
    <>
      <div className="eq-console">
        <div className="eq-console-bar">
          <div className="surv-health-row">
            <span className={`pill ${pending.length > 0 ? "pill-due-soon" : "pill-outline"}`}>
              {pending.length} pending
            </span>
            <span className="box-bay-tag mono">{reviewed.length} REVIEWED</span>
            <span className="box-micro mono">Decisions queue for backend validation</span>
          </div>
          <select className="select" aria-label="Filter extension requests" value={tab} onChange={(e) => setTab(e.target.value)}>
            <option value="pending">Pending ({pending.length})</option>
            <option value="reviewed">Reviewed ({reviewed.length})</option>
            <option value="all">All requests ({requests.length})</option>
          </select>
        </div>

        {visibleRows.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              icon={<IconClock size={24} />}
              title={tab === "pending" ? "No pending extension requests" : "No extension requests"}
              hint="Borrower-submitted requests will appear here."
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Equipment</th>
                  <th>Current due</th>
                  <th>Requested</th>
                  <th>Reason</th>
                  <th>Status / Time</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((request) => {
                  const borrower = usersById.get(request.borrowerUid);
                  const item =
                    equipmentById.get(request.equipmentId) ||
                    equipment.find((candidate) => candidate.borrowedBy === request.borrowerUid && candidate.status === STATUS_BORROWED);
                  const isPending = request.decision === "PENDING";
                  return (
                    <tr key={request.id}>
                      <td>
                        {borrower ? (
                          <Link className="bold" to={`/borrowers/${borrower.uid}`}>
                            {fullName(borrower)}
                          </Link>
                        ) : (
                          <span className="mono">{request.borrowerUid}</span>
                        )}
                      </td>
                      <td>
                        {item ? (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span className="box-bay-code mono">BOX {String(item.boxNumber || 0).padStart(2, "0")}</span>
                            <span>{item.name}</span>
                          </div>
                        ) : (
                          <span className="box-bay-tag mono">{request.equipmentId}</span>
                        )}
                      </td>
                      <td className="mono">{formatDateTime(request.currentDueAt || item?.dueAt)}</td>
                      <td>
                        <span className="box-due-badge mono">+{request.requestedDurationMinutes} min</span>
                      </td>
                      <td>{request.reason || <span className="muted">—</span>}</td>
                      <td>
                        {isPending ? (
                          <span className="muted">{formatDateTime(request.requestedAt)}</span>
                        ) : (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span className={`pill ${request.decision === "APPROVED" ? "pill-available" : "pill-overdue"}`}>
                              {request.decision}
                            </span>
                            <span className="muted small">{formatDateTime(request.reviewedAt || request.requestedAt)}</span>
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {isPending ? (
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setSelected(request);
                              setReason("");
                              setReasonError("");
                            }}
                          >
                            Review
                          </button>
                        ) : (
                          <span className="muted small">{request.decisionReason || "—"}</span>
                        )}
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

      {selected && (
        <Modal
          title="Review extension request"
          subtitle={selectedItem ? `BOX ${String(selectedItem.boxNumber || 0).padStart(2, "0")} · ${selectedItem.name}` : selected.equipmentId}
          onClose={busy ? undefined : () => setSelected(null)}
        >
          <div className="mr-form">
            <div className="mr-summary">
              <span className="box-due-badge mono">+{selected.requestedDurationMinutes} min</span>
              <span className="mr-borrower">
                By <strong>{selectedBorrower ? fullName(selectedBorrower) : selected.borrowerUid}</strong>
              </span>
              {selectedDueAt ? <span className="box-micro mono" style={{ marginLeft: "auto" }}>Due {formatDateTime(selectedDueAt)}</span> : null}
            </div>

            {selected.reason && (
              <div className="confirm-box">
                <div className="confirm-copy">
                  <div className="confirm-meta mono">BORROWER REASON</div>
                  <p>{selected.reason}</p>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="extension-decision-reason">Decision reason</label>
              <div className="mr-quick-row">
                {QUICK_DECISION_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`mr-quick-chip${reason === preset ? " active" : ""}`}
                    onClick={() => {
                      setReason(preset);
                      setReasonError("");
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="extension-decision-reason"
                className={`textarea mr-textarea${reasonError ? " invalid" : ""}`}
                rows={2}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError("");
                }}
                maxLength={500}
                autoFocus
                placeholder="Or type a short reason…"
              />
              {reasonError && <span className="field-error">{reasonError}</span>}
            </div>

            <div className="modal-actions eq-modal-footer">
              <button className="btn btn-outline" onClick={() => setSelected(null)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-danger" onClick={() => submitDecision("REJECTED")} disabled={busy}>
                {busy ? <Spinner sm /> : "Reject"}
              </button>
              <button className="btn btn-primary" onClick={() => submitDecision("APPROVED")} disabled={busy}>
                {busy ? <Spinner sm light /> : "Approve"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
