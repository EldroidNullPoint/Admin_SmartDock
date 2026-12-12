import { collection, doc, runTransaction } from "firebase/firestore";
import { auth, db } from "../firebase";

const settingsRef = () => doc(db, "notificationSettings", "admin");

export async function saveNotificationSettings(settings, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5) throw new Error("INVALID_AUDIT_REASON");
  const now = Date.now();
  const actor = {
    uid: auth.currentUser?.uid || "",
    email: auth.currentUser?.email || "",
  };
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(settingsRef());
    const previous = existing.exists() ? existing.data() : {};
    tx.set(settingsRef(), { ...settings, updatedAt: now, updatedBy: actor.uid });
    tx.set(doc(collection(db, "adminActions")), {
      action: "notification_settings_updated",
      actorUid: actor.uid,
      actorEmail: actor.email,
      targetType: "notificationSettings",
      targetId: "admin",
      reason: normalizedReason,
      previousState: previous,
      resultingState: settings,
      timestamp: now,
    });
  });
}
