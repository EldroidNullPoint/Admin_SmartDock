import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUsers } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { useToast } from "../context/ToastContext";
import { setBorrowerStatus } from "../services/adminService";
import { friendlyError } from "../services/errors";
import { formatDate, fullName, initials } from "../utils/loan";
import { EmptyState, ErrorCard, Modal, PageLoading, Pagination, Spinner } from "../components/ui";
import { IconCheck, IconClose, IconPeople, IconSearch } from "../components/ui/Icons";

export default function RegistrationsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { docs: users, loading, error } = useUsers();
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState(null); // { user, status, title, defaultReason, danger }
  const [busy, setBusy] = useState(false);

  const pending = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION")
      .filter((u) => !q || `${u.firstName} ${u.lastName} ${u.email} ${u.uid}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [users, search]);

  const reviewed = useMemo(
    () =>
      users
        .filter((u) => u.accountStatus === "APPROVED_NO_RFID" || u.accountStatus === "REJECTED")
        .sort((a, b) => (b.accountStatusUpdatedAt || b.createdAt) - (a.accountStatusUpdatedAt || a.createdAt)),
    [users],
  );
  const pendingPg = usePagination(pending, 10);
  const reviewedPg = usePagination(reviewed, 8);

  const confirmDecision = async (reason) => {
    if (!decision) return;
    setBusy(true);
    try {
      await setBorrowerStatus(decision.user.uid, decision.status, reason);
      toast.success(
        decision.status === "APPROVED_NO_RFID"
          ? `${fullName(decision.user)} approved.`
          : `${fullName(decision.user)} rejected.`,
      );
      setDecision(null);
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
      <div className="eq-console">
        <div className="eq-console-bar">
          <div className="input-wrap search">
            <input
              className="input"
              placeholder="Search pending name or e-mail…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="eye" style={{ pointerEvents: "none" }}>
              <IconSearch />
            </span>
          </div>
          <span className="muted small mono" style={{ marginLeft: "auto" }}>
            {pending.length} pending
          </span>
        </div>

        <div style={{ padding: 20 }}>
          {pending.length === 0 ? (
            <EmptyState
              icon={<IconPeople size={24} />}
              title={search ? "No matching registrations" : "No pending registrations"}
              hint={
                search
                  ? "Try clearing the search query."
                  : "All newly registered borrower accounts have been reviewed."
              }
            />
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {pendingPg.pageItems.map((u) => (
                <div key={u.uid} className="row-card">
                  <div className="avatar">{initials(u)}</div>
                  <div className="grow">
                    <div className="inline" style={{ gap: 8 }}>
                      <span className="title">{fullName(u)}</span>
                      <span className="pill pill-due-soon">Pending</span>
                      <span className="pill pill-outline">
                        {u.provider === "google.com" ? "Google" : "E-mail"}
                      </span>
                    </div>
                    <div className="meta">
                      {u.email} · Registered {formatDate(u.createdAt)}
                    </div>
                  </div>
                  <div className="inline">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={() =>
                        setDecision({
                          user: u,
                          status: "APPROVED_NO_RFID",
                          title: `Approve ${fullName(u)}`,
                          subtitle: "Approves this account for borrowing. You can assign an RFID card afterwards.",
                          defaultReason: "Registration verified by admin.",
                          confirmLabel: "Approve account",
                          danger: false,
                        })
                      }
                    >
                      <IconCheck size={15} />
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy}
                      onClick={() =>
                        setDecision({
                          user: u,
                          status: "REJECTED",
                          title: `Reject ${fullName(u)}`,
                          subtitle: "Blocks this registration from accessing SmartDock.",
                          defaultReason: "",
                          confirmLabel: "Reject account",
                          danger: true,
                        })
                      }
                    >
                      <IconClose size={15} />
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => navigate(`/borrowers/${u.uid}`)}
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <Pagination
          page={pendingPg.page}
          totalItems={pendingPg.totalItems}
          pageSize={pendingPg.pageSize}
          onPageChange={pendingPg.setPage}
          onPageSizeChange={pendingPg.setPageSize}
        />
      </div>

      {reviewed.length > 0 && (
        <div className="section mt-24">
          <div className="section-head">
            <div>
              <h2>Recently reviewed</h2>
              <p>Approved accounts awaiting RFID assignment and rejected registrations</p>
            </div>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {reviewedPg.pageItems.map((u) => (
              <div key={u.uid} className="row-card">
                <div className="avatar">{initials(u)}</div>
                <div className="grow">
                  <div className="inline" style={{ gap: 8 }}>
                    <span className="title">{fullName(u)}</span>
                    <span className={`pill ${u.accountStatus === "REJECTED" ? "pill-overdue" : "pill-available"}`}>
                      {u.accountStatus === "REJECTED" ? "Rejected" : "Approved · No RFID"}
                    </span>
                  </div>
                  <div className="meta">
                    {u.email}
                    {u.accountStatusReason ? ` · ${u.accountStatusReason}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => navigate(`/borrowers/${u.uid}`)}
                >
                  Open profile
                </button>
              </div>
            ))}
          </div>
          <div className="eq-console mt-12">
            <Pagination
              page={reviewedPg.page}
              totalItems={reviewedPg.totalItems}
              pageSize={reviewedPg.pageSize}
              onPageChange={reviewedPg.setPage}
              onPageSizeChange={reviewedPg.setPageSize}
              pageSizeOptions={[8, 16, 32]}
            />
          </div>
        </div>
      )}

      {decision && (
        <ApprovalDialog
          decision={decision}
          busy={busy}
          onClose={() => setDecision(null)}
          onConfirm={confirmDecision}
        />
      )}
    </>
  );
}

function ApprovalDialog({ decision, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState(decision.defaultReason || "");
  const [error, setError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <Modal title={decision.title} subtitle={decision.subtitle} onClose={busy ? undefined : onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="reg-reason">Audit reason</label>
          <textarea
            id="reg-reason"
            className={`textarea${error ? " invalid" : ""}`}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            placeholder={decision.danger ? "e.g. Unrecognized email or duplicate account" : "Registration verified by admin."}
            autoFocus
          />
          {error && <span className="field-error">{error}</span>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={`btn ${decision.danger ? "btn-danger" : "btn-primary"}`} disabled={busy}>
            {busy ? <Spinner sm light /> : decision.confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
