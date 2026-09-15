import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { friendlyAuthError } from "../services/errors";
import { isValidEmail } from "../utils/validators";
import { Spinner } from "../components/ui";
import { AuthSide } from "./LoginPage";

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(email)) return setError("Enter a valid e-mail address.");
    setError("");
    setBusy(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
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
          <h2>Forgot password</h2>
          <p className="sub">We will e-mail you a link to choose a new password.</p>
          {sent ? (
            <div className="card-success">
              Reset link sent to <strong>{email}</strong>. Check your inbox, then{" "}
              <Link to="/login">go back to login</Link>.
            </div>
          ) : (
            <>
              <div className="field">
                <label htmlFor="email">E-mail</label>
                <input
                  id="email"
                  className="input"
                  type="email"
                  placeholder="admin@school.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {error && <span className="field-error">{error}</span>}
              </div>
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? <Spinner light /> : "Send reset link"}
              </button>
              <p className="foot">
                Remembered it? <Link to="/login">Log in</Link>
              </p>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
