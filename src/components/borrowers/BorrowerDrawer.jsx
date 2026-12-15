import { useMemo, useState } from "react";
import { Drawer, DetailRow, EquipmentThumb, Modal, Spinner, StatusPill, TypePill } from "../ui";
import { IconFlag } from "../ui/Icons";
import { useToast } from "../../context/ToastContext";
import { useNotifications } from "../../hooks/useData";
import { flagBorrower, unflagBorrower, updateProfile } from "../../services/userService";
import { friendlyError } from "../../services/errors";
import { formatDate, formatDateTime, fullName, initials } from "../../utils/loan";
import { useLoanHelpers } from "../../hooks/policyContext";
import { isValidName, isValidRfidUid, normalizeRfidUid } from "../../utils/validators";
import { assignRfid, disableRfid, setBorrowerStatus } from "../../services/adminService";

const TABS = ["Access & RFID", "Profile", "Loans", "History", "Inbox"];

export default function BorrowerDrawer({ user, equipment, transactions, now, onClose }) {
  const toast = useToast();
  const { dueLabel } = useLoanHelpers();
  const [tab, setTab] = useState("Access & RFID");
  const [flagModal, setFlagModal] = useState(false);
  const [reasonAction, setReasonAction] = useState(null);
  const [busy, setBusy] = useState(false);

  const pending = user.accountStatus === "REGISTERED_PENDING_VERIFICATION";
  const rejected = user.accountStatus === "REJECTED";
  const loans = useMemo(() => equipment.filter((e) => e.borrowedBy === user.uid), [equipment, user.uid]);
  const history = useMemo(() => transactions.filter((t) => t.uid === user.uid), [transactions, user.uid]);

  const run = async (fn, message) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
      setFlagModal(false);
      setReasonAction(null);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      leading={<div className="avatar avatar-lg">{initials(user)}</div>}
      title={fullName(user)}
      subtitle={user.email}
      meta={
        <>
          Joined {formatDate(user.createdAt)} · <span className="mono">{user.uid}</span>
        </>
      }
      onClose={onClose}
    >
      <div className="inline" style={{ gap: 8 }}>
        <span className={`pill ${user.provider === "google.com" ? "pill-outline" : "pill-borrowed"}`}>
          {user.provider === "google.com" ? "Google account" : "Email account"}
        </span>
        {pending ? (
          <span className="pill pill-due-soon">Pending approval</span>
        ) : rejected ? (
          <span className="pill pill-overdue">Rejected</span>
        ) : user.rfidCardUid ? (
          <span className="pill pill-available">RFID registered</span>
        ) : (
          <span className="pill pill-due-soon">No RFID card</span>
        )}
        {user.flagged && <span className="pill pill-overdue">Flagged</span>}
      </div>

      {(user.flagged || user.wrongBoxWarnings > 0) && (
        <div className={`br-notice-card${user.flagged ? " has-flag" : ""}`}>
          {user.flagged && (
            <div className="br-notice-flag">
              <span className="br-notice-icon" aria-hidden="true">
                <IconFlag size={16} />
              </span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="br-notice-title">{user.flagReason || "Account flagged"}</div>
                {user.flaggedAt > 0 && (
                  <div className="br-notice-sub">Flagged {formatDateTime(user.flaggedAt)}</div>
                )}
              </div>
              <button
                type="button"
                className="btn br-remove-flag-btn"
                onClick={() =>
                  setReasonAction({
                    title: "Remove borrower flag",
                    success: "Flag removed.",
                    submit: (reason) => unflagBorrower(user.uid, reason),
                  })
                }
                disabled={busy}
              >
                Remove flag
              </button>
            </div>
          )}

          {user.wrongBoxWarnings > 0 && (
            <div className="br-notice-warn">
              <div className="br-notice-warn-head">
                <span className="bold" style={{ fontSize: 13 }}>Wrong-box warnings</span>
                <div className="br-warn-meter">
                  <div className="br-warn-bars" aria-hidden="true">
                    {[1, 2, 3].map((step) => (
                      <span key={step} className={step <= user.wrongBoxWarnings ? "is-filled" : ""} />
                    ))}
                  </div>
                  <span className="muted small">{user.wrongBoxWarnings} of 3</span>
                </div>
              </div>
              {user.wrongBoxLastAt > 0 && (
                <div className="meta" style={{ marginTop: 4 }}>
                  {formatDateTime(user.wrongBoxLastAt)}
                  {user.wrongBoxLastBoxNumber > 0
                    ? ` · Placed in Box ${user.wrongBoxLastBoxNumber}, belongs in Box ${user.wrongBoxLastExpectedBoxNumber}.`
                    : "."}
                </div>
              )}
              {user.accountStatus === "SUSPENDED" && user.blockedReason === "WRONG_BOX_WARNINGS" && (
                <div className="meta" style={{ color: "var(--error-red)", marginTop: 4 }}>
                  Auto-blocked after 3 warnings. Reinstate only after an in-person appeal.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {pending ? (
        <div className="br-access-stack">
          <div className="card-muted">
            <strong>Awaiting admin approval</strong>
            <div className="meta mt-8">
              Approve this registration to allow borrowing access. RFID card assignment, loans, and activity history become available once approved.
            </div>
          </div>

          <div className="br-access-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 0 }}>
            <DetailRow label="Applicant" value={fullName(user)} />
            <DetailRow label="E-mail" value={user.email} />
            <DetailRow label="Sign-in method" value={user.provider === "google.com" ? "Google" : "E-mail"} />
            <DetailRow label="Registered" value={formatDate(user.createdAt)} />
            <DetailRow label="Status" value="Pending verification" />
          </div>

          <div className="inline" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                setReasonAction({
                  status: "REJECTED",
                  title: "Reject registration",
                  success: "Registration rejected.",
                  danger: true,
                  submit: (reason) => setBorrowerStatus(user.uid, "REJECTED", reason),
                })
              }
            >
              Reject
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                setReasonAction({
                  status: "APPROVED_NO_RFID",
                  title: "Approve registration",
                  success: "Borrower approved; you can now assign an RFID card.",
                  defaultReason: "Registration verified by admin.",
                  submit: (reason) => setBorrowerStatus(user.uid, "APPROVED_NO_RFID", reason),
                })
              }
            >
              Approve account
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="br-tabs">
            {TABS.map((t) => (
              <button key={t} type="button" className={`br-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
                <span>{t}</span>
                {t === "Loans" && loans.length > 0 && <span className="br-tab-count">{loans.length}</span>}
              </button>
            ))}
          </div>

          {tab === "Access & RFID" && (
            <AccountControls
              user={user}
              busy={busy}
              onAction={(action) => setReasonAction({ ...action, submit: (reason) => setBorrowerStatus(user.uid, action.status, reason) })}
              onAssign={(cardUid, reason) => run(() => assignRfid(user.uid, cardUid, reason), "RFID card assigned and activated.")}
              onDisable={(reason, status) => run(() => disableRfid(user.uid, reason, status), status === "LOST" ? "RFID marked lost and disabled." : "RFID card disabled.")}
            />
          )}

          {tab === "Profile" && (
            <ProfileForm user={user} busy={busy} onSave={(data) => run(() => updateProfile(user.uid, data), "Profile saved.")} onFlag={() => setFlagModal(true)} />
          )}

          {tab === "Loans" &&
            (loans.length === 0 ? (
              <div className="card-muted">This borrower is not holding any equipment.</div>
            ) : (
              loans.map((e) => (
                <div key={e.id} className="row-card">
                  <EquipmentThumb equipment={e} size="thumb-sm" />
                  <div className="grow">
                    <div className="title">{e.name}</div>
                    <div className="meta">
                      Box {e.boxNumber} · borrowed {formatDateTime(e.borrowedAt)} · {dueLabel(e.dueAt, now)}
                    </div>
                  </div>
                  <StatusPill equipment={e} now={now} />
                </div>
              ))
            ))}

          {tab === "History" &&
            (history.length === 0 ? (
              <div className="card-muted">No borrow or return events yet.</div>
            ) : (
              history.map((t) => (
                <div key={t.id} className="row-card">
                  <div className="grow">
                    <div className="title">{t.equipmentName || t.equipmentId}</div>
                    <div className="meta">
                      Box {t.boxNumber} · {formatDateTime(t.timestamp)}
                    </div>
                  </div>
                  <TypePill type={t.type} />
                </div>
              ))
            ))}

          {tab === "Inbox" && <InboxTab uid={user.uid} />}
        </>
      )}

      {flagModal && (
        <FlagModal user={user} busy={busy} onClose={() => setFlagModal(false)} onConfirm={(reason) => run(() => flagBorrower(user.uid, reason), `${fullName(user)} flagged.`)} />
      )}
      {reasonAction && (
        <ReasonActionModal
          action={reasonAction}
          user={user}
          busy={busy}
          onClose={() => setReasonAction(null)}
          onConfirm={(reason) => run(() => reasonAction.submit(reason), reasonAction.success)}
        />
      )}
    </Drawer>
  );
}

function ProfileForm({ user, busy, onSave, onFlag }) {
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [notifications, setNotifications] = useState(user.notificationsEnabled);
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!isValidName(firstName)) errs.firstName = "Enter a first name.";
    if (!isValidName(lastName)) errs.lastName = "Enter a last name.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSave({ firstName, lastName, notificationsEnabled: notifications });
  };

  const dirty =
    firstName !== user.firstName || lastName !== user.lastName || notifications !== user.notificationsEnabled;

  return (
    <form onSubmit={submit} noValidate className="eq-modal-form">
      <div className="eq-modal-row-2">
        <div className="field">
          <label>First name</label>
          <input className={`input${errors.firstName ? " invalid" : ""}`} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          {errors.firstName && <span className="field-error">{errors.firstName}</span>}
        </div>
        <div className="field">
          <label>Last name</label>
          <input className={`input${errors.lastName ? " invalid" : ""}`} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          {errors.lastName && <span className="field-error">{errors.lastName}</span>}
        </div>
      </div>
      <label className="switch">
        <input type="checkbox" checked={notifications} onChange={(e) => setNotifications(e.target.checked)} />
        <span>Due-date reminders enabled</span>
      </label>
      <DetailRow label="E-mail" value={user.email} />
      <div className="modal-actions eq-modal-footer">
        {!user.flagged && (
          <button type="button" className="btn btn-danger" onClick={onFlag} disabled={busy}>
            <IconFlag size={16} />
            Flag account
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
          {busy ? <Spinner sm light /> : "Save changes"}
        </button>
      </div>
    </form>
  );
}

function AccountControls({ user, busy, onAction, onAssign, onDisable }) {
  const [cardUid, setCardUid] = useState(user.rfidCardUid);
  const [cardError, setCardError] = useState("");
  const pending = user.accountStatus === "REGISTERED_PENDING_VERIFICATION";
  const suspended = user.accountStatus === "SUSPENDED";
  const hasActiveCard = user.rfidCardUid && user.rfidStatus === "ACTIVE";

  const assign = (event) => {
    event.preventDefault();
    if (!isValidRfidUid(cardUid) || !cardUid.trim()) {
      setCardError("Enter a valid UID (4–32 letters/numbers with optional spaces, colons, or dashes).");
      return;
    }
    onAssign(normalizeRfidUid(cardUid), hasActiveCard ? "RFID replacement confirmed by staff" : "RFID issued by staff");
  };

  const accountTitle = suspended
    ? "Account suspended"
    : user.accountStatus === "REJECTED"
      ? "Registration rejected"
      : user.accountStatus === "APPROVED_NO_RFID"
        ? "Approved · No RFID"
        : "Account active";
  const accountSub =
    user.accountStatusReason ||
    (suspended
      ? "Borrowing disabled until reinstated"
      : user.accountStatus === "REJECTED"
        ? "Cannot borrow or register cards"
        : "Can borrow and return items");
  const rfidBadge = hasActiveCard
    ? "Active"
    : user.rfidStatus === "LOST"
      ? "Lost"
      : user.rfidStatus === "DISABLED"
        ? "Disabled"
        : "None";

  return (
    <div className="br-access-stack">
      <div className="br-access-row">
        <div className="inline" style={{ gap: 12 }}>
          <span
            className={`box-led ${suspended || user.accountStatus === "REJECTED" ? "box-led--red" : "box-led--green"}`}
            aria-hidden="true"
          />
          <div>
            <div className="bold" style={{ fontSize: 13.5 }}>{accountTitle}</div>
            <div className="meta">{accountSub}</div>
          </div>
        </div>
        <div className="inline">
          {pending && (
            <>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onAction({ status: "APPROVED_NO_RFID", title: "Approve borrower", success: "Borrower approved; RFID assignment is still required." })}>Approve</button>
              <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => onAction({ status: "REJECTED", title: "Reject registration", success: "Registration rejected." })}>Reject</button>
            </>
          )}
          {!pending && !suspended && user.accountStatus !== "REJECTED" && (
            <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => onAction({ status: "SUSPENDED", title: "Suspend borrower", success: "Borrower suspended. Existing loans remain unchanged." })}>
              Suspend account
            </button>
          )}
          {suspended && (
            <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => onAction({ status: user.rfidCardUid ? "ACTIVE" : "APPROVED_NO_RFID", title: "Reinstate borrower", success: "Borrower reinstated." })}>
              Reinstate account
            </button>
          )}
        </div>
      </div>

      {user.accountStatus !== "REJECTED" && !suspended && (
        <form className="eq-modal-form br-rfid-box" onSubmit={assign}>
          <div className="br-rfid-head">
            <span className="bold" style={{ fontSize: 13.5 }}>RFID card</span>
            <span className={`pill ${hasActiveCard ? "pill-available" : user.rfidStatus === "LOST" ? "pill-overdue" : "pill-outline"}`}>
              {rfidBadge}
            </span>
          </div>
          <div className="field">
            <label htmlFor="borrower-rfid" style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
              Card UID
            </label>
            <div className="br-rfid-row">
              <input
                id="borrower-rfid"
                className={`input mono${cardError ? " invalid" : ""}`}
                value={cardUid}
                onChange={(event) => {
                  setCardUid(event.target.value);
                  setCardError("");
                }}
                placeholder="04 A3 2B 1C"
                disabled={busy || user.accountStatus === "REGISTERED_PENDING_VERIFICATION"}
              />
              <button className="btn btn-primary btn-sm" type="submit" disabled={busy || user.accountStatus === "REGISTERED_PENDING_VERIFICATION"}>
                {hasActiveCard ? "Replace card" : "Assign card"}
              </button>
            </div>
            {cardError ? (
              <span className="field-error">{cardError}</span>
            ) : (
              <span className="field-hint">Spaces, colons, and dashes are ignored. Duplicate active UIDs are rejected.</span>
            )}
          </div>
          {hasActiveCard && (
            <div className="br-rfid-footer">
              <button className="btn btn-amber btn-sm" type="button" disabled={busy} onClick={() => onDisable("Card reported lost; disabled by staff", "LOST")}>Mark lost</button>
              <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => onDisable("Card disabled by staff", "DISABLED")}>Disable card</button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}

function ReasonActionModal({ action, user, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState(action.defaultReason || "");
  const [error, setError] = useState("");
  const submit = (event) => {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }
    onConfirm(reason.trim());
  };
  return (
    <Modal title={action.title} subtitle={fullName(user)} onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="account-action-reason">Reason</label>
          <textarea id="account-action-reason" className={`textarea${error ? " invalid" : ""}`} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} maxLength={500} autoFocus />
          {error && <span className="field-error">{error}</span>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner sm light /> : "Confirm"}</button>
        </div>
      </form>
    </Modal>
  );
}

function FlagModal({ user, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    if (reason.trim().length < 5) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }
    onConfirm(reason.trim());
  };
  return (
    <Modal title={`Flag ${fullName(user)}`} subtitle="FR-07: flagged accounts are highlighted for staff. The borrower app is not blocked." onClose={busy ? undefined : onClose}>
      <div className="field">
        <label>Reason</label>
        <textarea className={`textarea${error ? " invalid" : ""}`} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} placeholder="e.g. Repeated overdue returns" />
        {error && <span className="field-error">{error}</span>}
      </div>
      <div className="modal-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={submit} disabled={busy}>
          {busy ? <Spinner sm /> : "Flag account"}
        </button>
      </div>
    </Modal>
  );
}

function InboxTab({ uid }) {
  const { docs, loading, error } = useNotifications();
  const mine = useMemo(() => docs.filter((n) => n.uid === uid), [docs, uid]);
  if (loading) return <Spinner />;
  if (error) return <div className="card-error">Could not load notifications: {error.message}</div>;
  if (mine.length === 0) return <div className="card-muted">No notifications have been sent to this borrower.</div>;
  return mine.map((n) => (
    <div key={n.id} className={`row-card${n.read ? " muted-row" : ""}`}>
      <div className="grow">
        <div className="title" style={{ fontWeight: n.read ? 500 : 700 }}>{n.title}</div>
        <div className="body">{n.body}</div>
        <div className="meta">
          {formatDateTime(n.createdAt)} · {n.read ? "read" : "unread"}
        </div>
      </div>
      <TypePill type={n.type} />
      {!n.read && <span className="unread-dot" />}
    </div>
  ));
}
