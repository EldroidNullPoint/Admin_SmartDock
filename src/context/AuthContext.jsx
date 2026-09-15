import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

const AuthContext = createContext(null);

/**
 * status: "loading" | "signedOut" | "notAdmin" | "admin"
 * An account is an administrator when a document admins/{uid} exists.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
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
      login: (email, password) => signInWithEmailAndPassword(auth, email, password),
      logout: () => signOut(auth),
      resetPassword: (email) => sendPasswordResetEmail(auth, email),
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
