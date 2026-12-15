import { useEffect, useRef, useState } from "react";
import { useLoanHelpers } from "../../hooks/policyContext";
import { EQUIPMENT_PLACEHOLDER_IMAGE } from "../../config/site";
import { EQUIPMENT_STATUS } from "../../config/operations";
import { IconClose, IconInbox, IconShield, IconTrash } from "./Icons";
import SplitFlapClock from "./SplitFlapClock";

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
  const { isOverdue, dueState } = useLoanHelpers();
  let cls = "pill-available";
  let label = "Available";
  if (equipment.status === EQUIPMENT_STATUS.BORROWED) {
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
  } else if (equipment.status === EQUIPMENT_STATUS.RESERVE) {
    cls = "pill-reserve";
    label = "Reserve";
  } else if (equipment.status === EQUIPMENT_STATUS.MAINTENANCE) {
    cls = "pill-dark";
    label = "Maintenance";
  } else if (equipment.status === EQUIPMENT_STATUS.MISSING) {
    cls = "pill-overdue";
    label = "Missing";
  } else if (equipment.status === EQUIPMENT_STATUS.INACTIVE) {
    cls = "pill-outline";
    label = "Inactive";
  } else if (equipment.occupied === false) {
    cls = "pill-outline";
    label = "Empty";
  }
  return <span className={`pill ${cls}${large ? " pill-lg" : ""}`}>{label}</span>;
}

const TYPE_PILL = {
  borrow: ["pill-available", "Borrowed"],
  return: ["pill-borrowed", "Returned"],
  overdue: ["pill-overdue", "Overdue"],
  alert: ["pill-due-soon", "Alert"],
  due_soon: ["pill-due-soon", "Due soon"],
  warning: ["pill-due-soon", "Warning"],
};

export function TypePill({ type }) {
  const [cls, label] = TYPE_PILL[type] || ["pill-outline", type || "—"];
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function EquipmentThumb({ equipment, size = "" }) {
  return (
    <div className={`thumb ${size}`}>
      <img
        src={equipment.imageData || equipment.imageUrl || EQUIPMENT_PLACEHOLDER_IMAGE}
        alt=""
        loading="lazy"
        onError={(e) => {
          if (e.currentTarget.dataset.fallbackApplied) return;
          e.currentTarget.dataset.fallbackApplied = "true";
          e.currentTarget.src = EQUIPMENT_PLACEHOLDER_IMAGE;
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

export function Drawer({ title, subtitle, meta, leading, onClose, children }) {
  useEscape(onClose);
  return (
    <div className="drawer-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
            {leading}
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 20 }}>{title}</h2>
              {subtitle && <p className="muted small">{subtitle}</p>}
              {meta && <p className="muted small" style={{ marginTop: 2 }}>{meta}</p>}
            </div>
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

export function ConfirmDialog({ title, message, meta, confirmLabel = "Confirm", danger, busy, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={busy ? undefined : onClose}>
      <div className={`confirm-box${danger ? " is-danger" : ""}`}>
        <div className="confirm-icon" aria-hidden="true">
          {danger ? <IconTrash size={18} /> : <IconShield size={18} />}
        </div>
        <div className="confirm-copy">
          {meta && <div className="confirm-meta mono">{meta}</div>}
          <p>{message}</p>
        </div>
      </div>
      <div className="modal-actions eq-modal-footer">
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

const ODO_DIGITS = Array.from({ length: 20 }, (_, i) => i % 10);
const ODO_HEIGHT_EM = 1.15;

const clamp01 = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const inOut5 = (x) => (x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2);

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function OdometerStrip({ pos, blur }) {
  return (
    <span className="odo-col" aria-hidden="true">
      <span
        className="odo-strip"
        style={{
          transform: `translateY(${-pos * ODO_HEIGHT_EM}em)`,
          filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined,
        }}
      >
        {ODO_DIGITS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </span>
    </span>
  );
}

export function AnimatedNumber({ value, duration = 1600, minDigits = 1 }) {
  const target = Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0;
  const reduced = prefersReducedMotion();
  const [state, setState] = useState(() => ({
    val: reduced ? target : 0,
    speed: 0,
  }));
  const currentRef = useRef(reduced ? target : 0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = target;
      setState({ val: target, speed: 0 });
      return undefined;
    }
    const startVal = currentRef.current;
    if (startVal === target) {
      setState({ val: target, speed: 0 });
      return undefined;
    }
    let rafId = 0;
    let startTime = null;
    const step = (ts) => {
      if (startTime === null) startTime = ts;
      const p = Math.min((ts - startTime) / duration, 1);
      const v = startVal + (target - startVal) * inOut5(p);
      const pPrev = Math.max(0, p - 0.02);
      const pNext = Math.min(1, p + 0.02);
      const vPrev = startVal + (target - startVal) * inOut5(pPrev);
      const vNext = startVal + (target - startVal) * inOut5(pNext);
      const mv = Math.abs(vNext - vPrev) / ((0.04 * duration) / 1000);
      currentRef.current = v;
      setState({ val: v, speed: mv });
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setState({ val: target, speed: 0 });
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  if (reduced) {
    const text = String(target).padStart(minDigits, "0");
    return <span className="odo">{text}</span>;
  }

  const v = state.val;
  const blur = clamp01(state.speed / 14) * 2.5;
  const digitsCount = Math.max(minDigits, String(Math.max(target, Math.floor(v))).length);
  const cols = [];
  for (let i = digitsCount - 1; i >= 0; i--) {
    const place = Math.pow(10, i);
    const pos =
      i === 0
        ? v % 10
        : (Math.floor(v / place) % 10) + clamp01((v % place) - (place - 1));
    cols.push(<OdometerStrip key={i} pos={pos} blur={i === 0 ? blur : blur * 0.5} />);
  }

  return (
    <span className="odo stat-value-animate" aria-label={String(target).padStart(minDigits, "0")}>
      {cols}
    </span>
  );
}

function pageWindow(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, page - 1);
  const right = Math.min(totalPages - 1, page + 1);
  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < totalPages - 1) pages.push("...");
  pages.push(totalPages);
  return pages;
}

export function Pagination({
  page,
  totalItems,
  pageSize,
  onPageChange,
}) {
  if (!totalItems) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const pages = pageWindow(page, totalPages);

  return (
    <div className="pagination-bar" role="navigation" aria-label="Pagination">
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Prev
        </button>
        <div className="pagination-pages">
          {pages.map((p, idx) =>
            p === "..." ? (
              <span key={`e-${idx}`} className="pagination-ellipsis">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={`pagination-btn pagination-num${p === page ? " active" : ""}`}
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          className="pagination-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function LiveClock({ className = "" }) {
  return <SplitFlapClock className={className} />;
}
