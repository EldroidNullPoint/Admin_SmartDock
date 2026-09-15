import { useAuth } from "../context/AuthContext";
import { IconShield } from "../components/ui/Icons";

export default function NotAdminPage() {
  const { user, logout } = useAuth();
  return (
    <div className="fullscreen-center">
      <div className="card" style={{ maxWidth: 480, width: "100%" }}>
        <div className="icon-circle amber" style={{ marginBottom: 14 }}>
          <IconShield />
        </div>
        <h2 style={{ fontSize: 22 }}>This account is not an administrator</h2>
        <p className="muted mt-8">
          You are signed in as <strong>{user?.email}</strong>, but there is no document for this
          account in the <span className="mono">admins</span> collection.
        </p>
        <div className="card-muted mt-16">
          To grant access, open the Firebase console → Firestore → collection{" "}
          <span className="mono">admins</span> → add a document whose ID is:
          <div className="mono bold mt-8" style={{ wordBreak: "break-all", color: "var(--text-primary)" }}>
            {user?.uid}
          </div>
          Then reload this page.
        </div>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button className="btn btn-primary" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
