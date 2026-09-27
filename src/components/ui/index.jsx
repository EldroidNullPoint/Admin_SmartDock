import { useEffect } from "react";
import { dueState, isOverdue } from "../../utils/loan";
import { imageFor, PLACEHOLDER_IMAGE } from "../../utils/equipmentImages";
import { IconClose, IconInbox } from "./Icons";

export function Spinner({ light, sm }) {
  return <div className={`spinner${light ? " light" : ""}${sm ? " sm" : ""}`} role="status" aria-label="Loading" />;
}

export function PageLoading() {
  return (
    <div className="center">
      <Spinner />
    </div>
  );
}

export function ErrorCard({ error, children }) {
  const permission = error?.code === "permission-denied";
  return (
    <div className="card-error">
      <strong>{permission ? "Firestore denied access." : "Could not load data."}</strong>{" "}
      {permission
        ? "Publish firestore.rules from this project and make sure your UID has a document in the admins collection."
        : error?.message}
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }) {
  return (
    <div className="empty-state">
      <div className="icon">{icon || <IconInbox size={24} />}</div>
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/**
 * Same four looks as EquipmentAdapter.kt: Available / Borrowed / Overdue and
 * (for the admin) Due soon; "Yours" is meaningless system-wide.
 */
export function StatusPill({ equipment, now = Date.now(), large }) {
  let cls = "pill-available";
  let label = "Available";
  if (equipment.status === "borrowed") {
    if (isOverdue(equipment, now)) {
      cls = "pill-overdue";
      label = "Overdue";
    } else if (dueState(equipment.dueAt, now) === "DUE_SOON") {
      cls = "pill-due-soon";
      label = "Due soon";
    } else {
      cls = "pill-borrowed";
      label = "Borrowed";
    }
  }
  return <span className={`pill ${cls}${large ? " pill-lg" : ""}`}>{label}</span>;
}

const TYPE_PILL = {
  borrow: ["pill-available", "Borrowed"],
  return: ["pill-borrowed", "Returned"],
  overdue: ["pill-overdue", "Overdue"],
  alert: ["pill-due-soon", "Alert"],
  due_soon: ["pill-due-soon", "Due soon"],
};

export function TypePill({ type }) {
  const [cls, label] = TYPE_PILL[type] || ["pill-outline", type || "—"];
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function EquipmentThumb({ equipment, size = "" }) {
  const fallbackImage = imageFor(equipment.name, equipment.category);
  return (
    <div className={`thumb ${size}`}>
      <img
        src={equipment.imageData || equipment.imageUrl || fallbackImage}
        alt=""
        loading="lazy"
        onError={(e) => {
          if (e.currentTarget.dataset.fallbackApplied) return;
          e.currentTarget.dataset.fallbackApplied = "true";
          e.currentTarget.src = equipment.imageData || equipment.imageUrl ? fallbackImage : PLACEHOLDER_IMAGE;
        }}
      />
    </div>
  );
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

export function Modal({ title, subtitle, onClose, children, width }) {
  useEscape(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" style={width ? { maxWidth: width } : undefined}>
        <div className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="sub" style={{ marginBottom: 0 }}>{subtitle}</p>}
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>
        <div className="mt-16">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({ title, subtitle, onClose, children }) {
  useEscape(onClose);
  return (
    <div className="drawer-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div>
            <h2 style={{ fontSize: 20 }}>{title}</h2>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = "Confirm", danger, busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={busy ? undefined : onClose}>
      <p style={{ fontSize: 14 }}>{message}</p>
      <div className="modal-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm} disabled={busy}>
          {busy ? <Spinner sm light={!danger} /> : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function DetailRow({ label, value, valueClass }) {
  return (
    <div className="detail-row">
      <span className="k">{label}</span>
      <span className={`v ${valueClass || ""}`}>{value}</span>
    </div>
  );
}
