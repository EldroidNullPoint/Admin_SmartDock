import { useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { POLICY_SCHEMA_DEFAULTS } from "../config/policy";
import { useAuth } from "../context/AuthContext";
import { PolicyContext } from "./policyContext";
import { isUiPreview, PREVIEW_POLICY } from "../preview/mockData";

/**
 * Reads the shared borrowing policy from appConfig/borrowingPolicy. The
 * Firestore document is authoritative; POLICY_SCHEMA_DEFAULTS only fills in
 * fields for a policy that has not been configured yet.
 */
export function PolicyProvider({ children }) {
  const { status } = useAuth();
  const [policy, setPolicy] = useState(() =>
    isUiPreview ? PREVIEW_POLICY : POLICY_SCHEMA_DEFAULTS,
  );
  const [configured, setConfigured] = useState(isUiPreview);
  const [loading, setLoading] = useState(!isUiPreview);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isUiPreview) {
      setPolicy(PREVIEW_POLICY);
      setConfigured(true);
      setError(null);
      setLoading(false);
      return undefined;
    }
    if (status !== "admin") {
      setPolicy(POLICY_SCHEMA_DEFAULTS);
      setConfigured(false);
      setError(null);
      setLoading(status === "loading");
      return undefined;
    }
    setLoading(true);
    return onSnapshot(
      doc(db, "appConfig", "borrowingPolicy"),
      (snapshot) => {
        setPolicy({
          ...POLICY_SCHEMA_DEFAULTS,
          ...(snapshot.exists() ? snapshot.data() : {}),
        });
        setConfigured(snapshot.exists());
        setError(null);
        setLoading(false);
      },
      (listenerError) => {
        console.error("borrowing policy listener failed", listenerError);
        setError(listenerError);
        setLoading(false);
      },
    );
  }, [status]);

  const value = useMemo(() => {
    const loanDurationMs =
      Math.max(1, Number(policy.defaultMaxDurationMinutes) || 0) * 60000;
    const graceMs = Math.max(0, Number(policy.overdueGraceMinutes) || 0) * 60000;
    return { policy, configured, loading, error, loanDurationMs, graceMs };
  }, [policy, configured, loading, error]);

  return <PolicyContext.Provider value={value}>{children}</PolicyContext.Provider>;
}
