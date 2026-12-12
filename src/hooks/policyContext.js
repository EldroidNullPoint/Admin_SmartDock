import { createContext, useContext, useMemo } from "react";
import { DUE_SOON_WINDOW_MINUTES } from "../config/policy";
import { dueAtFor, dueLabel, dueState, isEscalated, isOverdue } from "../utils/loan";

export const PolicyContext = createContext(null);

export function usePolicy() {
  const ctx = useContext(PolicyContext);
  if (!ctx) throw new Error("usePolicy must be used inside <PolicyProvider>");
  return ctx;
}

/**
 * Loan helpers bound to the live policy. Use these instead of importing loan
 * duration constants directly, so every screen reads the same configuration.
 */
export function useLoanHelpers() {
  const { loanDurationMs, graceMs } = usePolicy();
  return useMemo(() => {
    const dueSoonMs = DUE_SOON_WINDOW_MINUTES * 60000;
    return {
      loanDurationMs,
      graceMs,
      dueSoonMs,
      dueAtFor: (borrowedAt) => dueAtFor(borrowedAt, loanDurationMs),
      isOverdue,
      isEscalated: (equipment, now) => isEscalated(equipment, now, graceMs),
      dueState: (dueAt, now) => dueState(dueAt, now, dueSoonMs),
      dueLabel: (dueAt, now) => dueLabel(dueAt, now, dueSoonMs),
    };
  }, [loanDurationMs, graceMs]);
}
