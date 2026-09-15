import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { friendlyAuthError } from "../services/errors";
import { isValidEmail } from "../utils/validators";
import { Spinner } from "../components/ui";
import { IconEye, IconEyeOff } from "../components/ui/Icons";

export function AuthSide() {
  return (
    <div className="auth-side">
      <img src="/logo.jpg" alt="" />
      <h1>SmartDock Administrator</h1>
      <p>
        Real-time monitoring for the RFID-based equipment tower: every box, every borrower, every
        alert — straight from Firebase.
      </p>
      <ul>
        <li>Live status of all SmartDock boxes</li>
        <li>Borrower profiles and RFID card registration</li>
        <li>Complete borrow / return history</li>
        <li>Overdue escalation and unauthorized-removal alerts</li>
      </ul>
    </div>
  );
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (status === "admin" || status === "notAdmin") {
    return <Navigate to={location.state?.from || "/"} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(email)) return setError("Enter a valid e-mail address.");
    if (!password) return setError("Enter your password.");
    setError("");
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthSide />
      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit} noValidate>
          <h2>Welcome back</h2>
          <p className="sub">Sign in with your administrator account to continue.</p>

          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              className={`input${error && !isValidEmail(email) ? " invalid" : ""}`}
              type="email"
              autoComplete="username"
              placeholder="admin@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="input-wrap">
              <input
                id="password"
                className="input"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" className="eye" onClick={() => setShow((s) => !s)} aria-label="Toggle password">
                {show ? <IconEyeOff /> : <IconEye />}
              </button>
            </div>
            {error && <span className="field-error">{error}</span>}
          </div>
          <div className="row-between">
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy ? <Spinner light /> : "Login"}
          </button>
          <p className="foot">
            Only accounts listed in the <span className="mono">admins</span> collection can open the
            dashboard.
          </p>
        </form>
      </div>
    </div>
  );
}
