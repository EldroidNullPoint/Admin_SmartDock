import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { NOTIFICATION_SETTING_FIELDS, NOTIFICATION_SETTINGS_DEFAULTS } from "../config/notifications";
import { isUiPreview, PREVIEW_NOTIFICATION_SETTINGS } from "../preview/mockData";
import { saveNotificationSettings } from "../services/notificationSettingsService";
import { friendlyError } from "../services/errors";
import { useToast } from "../context/ToastContext";
import { ErrorCard, PageLoading, Spinner } from "../components/ui";

export default function NotificationSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState(NOTIFICATION_SETTINGS_DEFAULTS);
  const [reason, setReason] = useState("");
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isUiPreview) {
      setSettings(PREVIEW_NOTIFICATION_SETTINGS);
      setConfigured(true);
      setLoading(false);
      return undefined;
    }
    return onSnapshot(
      doc(db, "notificationSettings", "admin"),
      (snapshot) => {
        setSettings({ ...NOTIFICATION_SETTINGS_DEFAULTS, ...(snapshot.exists() ? snapshot.data() : {}) });
        setConfigured(snapshot.exists());
        setLoading(false);
      },
      (listenerError) => {
        setError(listenerError);
        setLoading(false);
      },
    );
  }, []);

  const save = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 5) {
      toast.error("Enter a reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    try {
      await saveNotificationSettings(settings, reason);
      toast.success("Notification settings saved.");
      setReason("");
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="card-muted mb-16">
        These settings are stored in <span className="mono">notificationSettings/admin</span>. The backend/notification
        sender must read them when it is implemented; the web UI alone does not deliver email or push notifications.
      </div>

      {!configured && (
        <div className="card-error mb-16">
          <strong>No notification settings configured yet.</strong> The values below are defaults; save once to create the
          document.
        </div>
      )}

      <form className="stack" onSubmit={save}>
        <section className="stack">
          {NOTIFICATION_SETTING_FIELDS.map(([key, label]) => (
            <label className="switch" key={key}>
              <input
                type="checkbox"
                checked={Boolean(settings[key])}
                onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.checked }))}
              />
              <span>{label}</span>
            </label>
          ))}
        </section>
        <div className="field">
          <label htmlFor="notification-reason">Reason for change</label>
          <textarea
            id="notification-reason"
            className="textarea"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            required
            placeholder="Why are these notification settings being changed?"
          />
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy} style={{ alignSelf: "flex-start" }}>
          {busy ? <Spinner sm light /> : "Save notification settings"}
        </button>
      </form>
    </>
  );
}
