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

const TABS = ["Profile", "Loans", "History", "Inbox"];

export default function BorrowerDrawer({ user, equipment, transactions, now, onClose }) {
  const toast = useToast();
  const { dueLabel } = useLoanHelpers();
  const [tab, setTab] = useState("Profile");
  const [flagModal, setFlagModal] = useState(false);
  const [reasonAction, setReasonAction] = useState(null);
  const [busy, setBusy] = useState(false);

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
    <Drawer title={fullName(user)} subtitle={user.email} onClose={onClose}>
      <div className="inline">
        <div className="avatar avatar-lg">{initials(user)}</div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="inline">
            <span className={`pill ${user.provider === "google.com" ? "pill-outline" : "pill-borrowed"}`}>{user.provider === "google.com" ? "Google account" : "E-mail account"}</span>
            {user.rfidCardUid ? <span className="pill pill-available">RFID card registered</span> : <span className="pill pill-due-soon">No RFID card linked</span>}
            {user.flagged && <span className="pill pill-overdue">Flagged</span>}
          </div>
          <span className="muted small">Joined {formatDate(user.createdAt)} · uid <span className="mono">{user.uid}</span></span>
        </div>
      </div>

      {user.flagged && (
        <div className="card-error">
          <strong>Account flagged</strong> {user.flaggedAt ? `on ${formatDateTime(user.flaggedAt)}` : ""}
          {user.flagReason && <div className="mt-8">{user.flagReason}</div>}
          <div className="mt-8">
            <button className="btn btn-outline btn-sm" onClick={() => setReasonAction({ title: "Remove borrower flag", success: "Flag removed.", submit: (reason) => unflagBorrower(user.uid, reason) })} disabled={busy}>
              Remove flag
            </button>
          </div>
        </div>
      )}

      {user.wrongBoxWarnings > 0 && (
        <div className="card-muted">
          <strong>Wrong-box warnings: {user.wrongBoxWarnings} of 3</strong>
          {user.wrongBoxLastAt > 0 && (
            <div className="meta">
              Last warning {formatDateTime(user.wrongBoxLastAt)}
              {user.wrongBoxLastBoxNumber > 0
                ? `: item placed in Box ${user.wrongBoxLastBoxNumber}, correct box is Box ${user.wrongBoxLastExpectedBoxNumber}.`
                : "."}
            </div>
          )}
          {user.accountStatus === "SUSPENDED" && user.blockedReason === "WRONG_BOX_WARNINGS" && (
            <div className="mt-8">
              Automatically blocked after 3 warnings. Reinstate only after an in-person appeal at the main office.
            </div>
          )}
        </div>
      )}

      <AccountControls
        user={user}
        busy={busy}
        onAction={(action) => setReasonAction({ ...action, submit: (reason) => setBorrowerStatus(user.uid, action.status, reason) })}
        onAssign={(cardUid, reason) => run(() => assignRfid(user.uid, cardUid, reason), "RFID card assigned and activated.")}
        onDisable={(reason, status) => run(() => disableRfid(user.uid, reason, status), status === "LOST" ? "RFID marked lost and disabled." : "RFID card disabled.")}
      />

      <div className="chip-row">
        {TABS.map((t) => (
          <button key={t} className={`chip${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
            {t}
            {t === "Loans" && loans.length > 0 ? ` (${loans.length})` : ""}
          </button>
        ))}
      </div>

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
    <form onSubmit={submit} noValidate className="stack">
      <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label>First name</label>
          <input className={`input${errors.firstName ? " invalid" : ""}`} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          {errors.firstName && <span className="field-error">{errors.firstName}</span>}
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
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
      <div className="modal-actions" style={{ marginTop: 6 }}>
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

  return (
    <section className="card-muted stack" style={{ gap: 12 }}>
      <div>
        <strong>Borrower access</strong>
        <div className="meta">{user.accountStatus.replaceAll("_", " ")} · RFID {user.rfidStatus.replaceAll("_", " ")}</div>
        {user.accountStatusReason && <div className="meta">{user.accountStatusReason}</div>}
      </div>
      {pending && (
        <div className="inline">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onAction({ status: "APPROVED_NO_RFID", title: "Approve borrower", success: "Borrower approved; RFID assignment is still required." })}>Approve</button>
          <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => onAction({ status: "REJECTED", title: "Reject registration", success: "Registration rejected." })}>Reject</button>
        </div>
      )}
      {!pending && !suspended && user.accountStatus !== "REJECTED" && (
        <button className="btn btn-outline btn-sm" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => onAction({ status: "SUSPENDED", title: "Suspend borrower", success: "Borrower suspended. Existing loans remain unchanged." })}>
          Suspend account
        </button>
      )}
      {suspended && (
        <button className="btn btn-outline btn-sm" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => onAction({ status: user.rfidCardUid ? "ACTIVE" : "APPROVED_NO_RFID", title: "Reinstate borrower", success: "Borrower reinstated." })}>
          Reinstate account
        </button>
      )}
      {user.accountStatus !== "REJECTED" && !suspended && (
        <form className="stack" onSubmit={assign}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="borrower-rfid">Assign or replace RFID UID</label>
            <input id="borrower-rfid" className={`input mono${cardError ? " invalid" : ""}`} value={cardUid} onChange={(event) => { setCardUid(event.target.value); setCardError(""); }} placeholder="04 A3 2B 1C" disabled={busy || user.accountStatus === "REGISTERED_PENDING_VERIFICATION"} />
            {cardError ? <span className="field-error">{cardError}</span> : <span className="field-hint">Enter the UID verified by the authorized enrollment process. Spaces, colons and dashes are ignored. A UID already active on another borrower is rejected.</span>}
          </div>
          <button className="btn btn-outline btn-sm" type="submit" disabled={busy || user.accountStatus === "REGISTERED_PENDING_VERIFICATION"}>
            {hasActiveCard ? "Replace card" : "Assign card"}
          </button>
          {hasActiveCard && (
            <div className="inline">
              <button className="btn btn-amber btn-sm" type="button" disabled={busy} onClick={() => onDisable("Card reported lost; disabled by staff", "LOST")}>Mark lost</button>
              <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => onDisable("Card disabled by staff", "DISABLED")}>Disable card</button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}

function ReasonActionModal({ action, user, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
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
