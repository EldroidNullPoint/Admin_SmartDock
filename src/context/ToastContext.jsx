import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { IconClose } from "../components/ui/Icons";

const ToastContext = createContext(null);
const EXIT_MS = 220;

function ToastIcon({ kind }) {
  if (kind === "success") {
    return (
      <svg className="toast-svg is-check" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
        <path
          d="M5 12.5 9.5 17 19 7.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === "error") {
    return (
      <svg className="toast-svg is-error" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
        <path
          d="M7 7l10 10M17 7L7 17"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return <span className="toast-info-dot" aria-hidden="true" />;
}

function ToastItem({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(toast.duration);
  const startRef = useRef(Date.now());
  const timerRef = useRef(null);

  useEffect(() => {
    if (toast.exiting || paused) return undefined;
    startRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);
    return () => clearTimeout(timerRef.current);
  }, [toast.id, toast.exiting, paused, onDismiss]);

  const handleMouseEnter = () => {
    if (toast.exiting) return;
    clearTimeout(timerRef.current);
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startRef.current));
    setPaused(true);
  };

  const handleMouseLeave = () => {
    if (toast.exiting) return;
    setPaused(false);
  };

  return (
    <div
      className={`toast ${toast.kind}${toast.exiting ? " is-exiting" : ""}${paused ? " is-paused" : ""}`}
      role={toast.kind === "error" ? "alert" : "status"}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <span className="toast-icon-well">
        <ToastIcon kind={toast.kind} />
      </span>
      <span className="toast-msg">{toast.message}</span>
      <button
        type="button"
        className="toast-close"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss alert"
      >
        <IconClose size={14} />
      </button>
      <span
        className="toast-progress"
        style={{ animationDuration: `${toast.duration}ms` }}
        aria-hidden="true"
      />
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, EXIT_MS);
  }, []);

  const push = useCallback((kind, message) => {
    const id = nextId.current++;
    const duration = kind === "error" ? 6000 : 3500;
    setToasts((t) => [...t, { id, kind, message, duration, exiting: false }]);
  }, []);

  const api = useMemo(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
