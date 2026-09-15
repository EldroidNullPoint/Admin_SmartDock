import { useMemo, useState } from "react";
import { Drawer, DetailRow, EquipmentThumb, Modal, Spinner, StatusPill, TypePill } from "../ui";
import { IconCard, IconFlag } from "../ui/Icons";
import { useToast } from "../../context/ToastContext";
import { useNotifications } from "../../hooks/useData";
import { flagBorrower, unflagBorrower, updateProfile } from "../../services/userService";
import { friendlyError } from "../../services/errors";
import { dueLabel, formatDate, formatDateTime, fullName, initials } from "../../utils/loan";
import { isValidName, isValidRfidUid, normalizeRfidUid } from "../../utils/validators";

const TABS = ["Profile", "Loans", "History", "Inbox"];

export default function BorrowerDrawer({ user, equipment, transactions, now, onClose }) {
  const toast = useToast();
  const [tab, setTab] = useState("Profile");
  const [flagModal, setFlagModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const loans = useMemo(() => equipment.filter((e) => e.borrowedBy === user.uid), [equipment, user.uid]);
  const history = useMemo(() => transactions.filter((t) => t.uid === user.uid), [transactions, user.uid]);

  const run = async (fn, message) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
      setFlagModal(false);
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
            <button className="btn btn-outline btn-sm" onClick={() => run(() => unflagBorrower(user.uid), "Flag removed.")} disabled={busy}>
              Remove flag
            </button>
          </div>
        </div>
      )}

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
    </Drawer>
  );
}

function ProfileForm({ user, busy, onSave, onFlag }) {
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [rfid, setRfid] = useState(user.rfidCardUid);
  const [notifications, setNotifications] = useState(user.notificationsEnabled);
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!isValidName(firstName)) errs.firstName = "Enter a first name.";
    if (!isValidName(lastName)) errs.lastName = "Enter a last name.";
    if (!isValidRfidUid(rfid)) errs.rfid = "Use 4–32 letters/numbers, optionally separated by spaces, colons or dashes (e.g. 04 A3 2B 1C).";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSave({ firstName, lastName, rfidCardUid: rfid, notificationsEnabled: notifications });
  };

  const dirty =
    firstName !== user.firstName || lastName !== user.lastName || normalizeRfidUid(rfid) !== user.rfidCardUid || notifications !== user.notificationsEnabled;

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
      <div className="field" style={{ marginBottom: 0 }}>
        <label>RFID card UID</label>
        <div className="input-wrap">
          <input className={`input mono${errors.rfid ? " invalid" : ""}`} placeholder="04 A3 2B 1C" value={rfid} onChange={(e) => setRfid(e.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconCard />
          </span>
        </div>
        {errors.rfid ? <span className="field-error">{errors.rfid}</span> : <span className="field-hint">The UID printed by the MFRC522 reader when the card is tapped. Leave blank to unlink. Saved in uppercase.</span>}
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

function FlagModal({ user, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Flag ${fullName(user)}`} subtitle="FR-07: flagged accounts are highlighted for staff. The borrower app is not blocked." onClose={busy ? undefined : onClose}>
      <div className="field">
        <label>Reason</label>
        <textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Repeated overdue returns" />
      </div>
      <div className="modal-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={() => onConfirm(reason)} disabled={busy}>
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
