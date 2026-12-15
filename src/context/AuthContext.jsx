import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { isUiPreview, PREVIEW_USER } from "../preview/mockData";

const AuthContext = createContext(null);

/**
 * status: "loading" | "signedOut" | "notAdmin" | "admin"
 * An account is an administrator when a document admins/{uid} exists.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (isUiPreview ? PREVIEW_USER : null));
  const [status, setStatus] = useState(() => (isUiPreview ? "admin" : "loading"));

  useEffect(() => {
    if (isUiPreview) return undefined;
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUser(null);
        setStatus("signedOut");
        return;
      }
      setUser(u);
      setStatus("loading");
      try {
        const snap = await getDoc(doc(db, "admins", u.uid));
        setStatus(snap.exists() ? "admin" : "notAdmin");
      } catch (err) {
        // permission-denied here means the admin rules were never published.
        console.error("admin check failed", err);
        setStatus("notAdmin");
      }
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isAdmin: status === "admin",
      login: (email, password) =>
        isUiPreview
          ? Promise.resolve(setUser(PREVIEW_USER), setStatus("admin"))
          : signInWithEmailAndPassword(auth, email, password),
      logout: () =>
        isUiPreview
          ? Promise.resolve(setUser(null), setStatus("signedOut"))
          : signOut(auth),
      resetPassword: (email) =>
        isUiPreview ? Promise.resolve() : sendPasswordResetEmail(auth, email),
    }),
    [user, status],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
